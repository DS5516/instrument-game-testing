const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const SheetExpression = require('../outputs/sheet-expression');
const SheetMusicXML = require('../outputs/sheet-musicxml');

const outputs = join(__dirname, '..', 'outputs');
const script = readFileSync(join(outputs, 'script.js'), 'utf8');
const html = readFileSync(join(outputs, 'index.html'), 'utf8');
const scaleX = 1.37;
const scaleY = 1.25;
const offsetX = 133;
const offsetY = -240;

// Provide just the DOM methods the editor uses for input, rendering, and storage.
class TestElement {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.handlers = new Map();
    this.textContent = '';
    this.value = '';
    this.checked = false;
    this.dataset = {};
    this.options = [];
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      contains: name => this.classes.has(name),
      toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name),
    };
  }

  append(...elements) {
    this.children.push(...elements);
    for (const element of elements) element.parentElement = this;
  }

  replaceChildren() { this.children = []; }
  addEventListener(type, callback) { this.handlers.set(type, callback); }
  dispatchEvent(event) { if(this.handlers.has(event.type))this.fire(event.type); return true; }
  getAttribute(name) { return this.attrs[name]; }
  add(option) { this.options.push(option); }

  setAttribute(name, value) {
    this.attrs[name] = String(value);
    if (name === 'data-sheet-note-id') this.dataset.sheetNoteId = value;
    if (name === 'class') this.classes = new Set(String(value).split(' '));
  }

  findAll(predicate) {
    return this.children.flatMap(element => [
      ...(predicate(element) ? [element] : []),
      ...element.findAll(predicate),
    ]);
  }

  find(predicate) { return this.findAll(predicate)[0] || null; }

  querySelector(selector) {
    return this.find(element => selector.startsWith('#') ? element.attrs.id === selector.slice(1) : element.tag === selector);
  }

  getScreenCTM() { return { inverse: () => ({ scaleX, scaleY, offsetX, offsetY }) }; }

  createSVGPoint() {
    return {
      matrixTransform(matrix) {
        return { x: (this.x - matrix.offsetX) / matrix.scaleX, y: (this.y - matrix.offsetY) / matrix.scaleY };
      },
    };
  }

  closest() { return null; }

  fire(type, fields = {}) {
    assert.ok(!this.disabled, `${this.tag} is enabled`);
    assert.ok(this.handlers.has(type), `${this.tag} handles ${type}`);
    this.handlers.get(type)({ target: this, preventDefault() {}, ...fields });
  }
}

function createEditor({musicXml=SheetMusicXML,storage=new Map()}={}) {
  const nodes = new Map([...html.matchAll(/id="(sheet-[^"]+|composer-page)"/g)]
    .map(([, id]) => ['#' + id, new TestElement(id)]));
  const svg = nodes.get('#sheet-staff');
  const viewport = new TestElement('viewport');
  viewport.clientWidth = 1450;
  viewport.append(svg);

  const control = id => nodes.get('#sheet-' + id);
  const input = (id, value) => { control(id).value = String(value); return control(id); };
  const toggle = (id, checked) => { control(id).checked = checked; return control(id); };
  const press = id => control(id).fire('click');
  const defaults = {
    instrument: 'piano', clef: 'treble', 'time-signature': '4/4', 'key-signature': 'C',
    duration: 1, dots: 0, tempo: 120, title: 'Score test', accidental: 'none', voice: 1,
    zoom: 100, grid: 8, ending: 0,
  };
  for (const [id, value] of Object.entries(defaults)) input(id, value);
  Object.assign(control('zoom'), { min: '50', max: '150', step: '5', defaultValue: '85' });
  toggle('note-names', true);
  control('time-signature').options = [{ value: '4/4' }];

  const timers = new Map();
  const documentEvents = new Map();
  const audioEvents = [];
  let now = 0;
  let sequence = 0;

  function enqueue(callback, delay) {
    const id = ++sequence;
    timers.set(id, { callback, at: now + delay });
    return id;
  }

  const sandbox = {
    document: {
      addEventListener: (type, callback) => documentEvents.set(type, callback),
      querySelector: selector => nodes.get(selector) || svg.querySelector(selector),
      querySelectorAll: selector => selector.includes('.sheet-note') ? svg.findAll(element =>
        element.classes.has('sheet-note') && (!selector.includes('.playing') || element.classes.has('playing'))) : [],
      createElementNS: (_, tag) => new TestElement(tag),
      createElement: tag => new TestElement(tag),
    },
    localStorage: { setItem: (key, value) => storage.set(key, value), getItem: key => storage.get(key) },
    info: { piano: { name: 'Piano' }, drums: { name: 'Drums' }, clarinet: { name: 'Clarinet' } },
    monophonicInstruments: new Set(['flute','clarinet']),
    SheetExpression,
    SheetMusicXML: musicXml,
    Event,
    Option: function (name, value) { Object.assign(this, { name, value }); },
    console,
    performance: { now: () => now },
    setTimeout: enqueue,
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: callback => enqueue(callback, 16),
    cancelAnimationFrame: id => timers.delete(id),
    ensureAudioReady: async () => true,
    loadInstrument: async () => null,
    playInstrumentNote(instrument, midi, _level, control, judge) {
      audioEvents.push({ kind: 'start', time: now, midi, instrument, control, judge });
      return { instrument, midi };
    },
    playDrum(part) {
      audioEvents.push({ kind: 'start', time: now, midi: part });
      return { instrument:'drums', midi:part };
    },
    stopVoice(voice) { audioEvents.push({ kind: 'stop', time: now, midi: voice.midi }); },
  };

  const start = script.indexOf('const sheetProjectsStorageKey=');
  const end = script.indexOf('function recordCompositionEvent(');
  assert.ok(start >= 0 && end > start, 'editor source is available to the harness');
  const context = vm.createContext(sandbox);
  const run = code => vm.runInContext(code, context);
  run(script.slice(start, end) + '\nsetupSheetMusicEditor();');

  function pointer(beat, step, eventType = 'click') {
    const point = run(`(() => {
      const layout = sheetStaffGeometry();
      return {
        x: sheetBeatToX(${beat}, layout),
        y: sheetStepToY(${step}, layout) + sheetBeatSystem(${beat}, layout) * layout.height,
      };
    })()`);
    svg.fire(eventType, { clientX: point.x * scaleX + offsetX, clientY: point.y * scaleY + offsetY });
  }

  function advancePlayback(until = Infinity, {late=false} = {}) {
    let cursorSeen = false;
    let steps = 0;
    while (timers.size) {
      assert.ok(++steps < 2000, 'playback ends and stops scheduling frames');
      const [id, { callback, at }] = [...timers].sort((left, right) => left[1].at - right[1].at)[0];
      if (at > until) break;
      timers.delete(id);
      now = late?until:at;
      callback();
      cursorSeen ||= svg.querySelector('#sheet-playhead').attrs.visibility === 'visible';
    }
    if (Number.isFinite(until)) now = until;
    return cursorSeen;
  }

  function keydown(key, fields={}) {
    let prevented=false;
    const event={key,target:nodes.get('#composer-page'),preventDefault(){prevented=true},...fields};
    documentEvents.get('keydown')(event);
    return prevented;
  }
  function flushRenderFrame() {
    const frame = [...timers].find(([, entry]) => entry.at === now + 16);
    assert.ok(frame, 'a render frame was scheduled');
    const [id, { callback }] = frame;
    timers.delete(id);
    callback();
  }

  return {
    run, svg, viewport, control, input, toggle, press, pointer, keydown, advancePlayback, flushRenderFrame, audioEvents, storage,
    composer:nodes.get('#composer-page'),
    notes: () => JSON.parse(run('JSON.stringify(sheetNotes)')),
    systems: () => svg.findAll(element => element.classes.has('sheet-system')),
  };
}

function mockScoreViewport(editor,width,height){
  const {svg,viewport}=editor,scrolls=[];
  const originX=73,originY=135;
  Object.assign(viewport,{
    clientWidth:width,clientHeight:height,clientLeft:1,clientTop:1,scrollLeft:0,scrollTop:0,
    getBoundingClientRect:()=>({left:originX-1,top:originY-1}),
    scrollTo({left,top,behavior}){
      viewport.scrollLeft=left;viewport.scrollTop=top;
      scrolls.push({left,top,behavior});
    },
  });
  Object.defineProperties(viewport,{
    scrollWidth:{get:()=>Math.max(viewport.clientWidth,Number(svg.attrs.width))},
    scrollHeight:{get:()=>Math.max(viewport.clientHeight,Number(svg.attrs.height))},
  });
  svg.getScreenCTM=()=>{
    const [, , w,h]=svg.attrs.viewBox.split(' ').map(Number);
    const a=Number(svg.attrs.width)/w,d=Number(svg.attrs.height)/h;
    const e=originX-viewport.scrollLeft,f=originY-viewport.scrollTop;
    return {a,d,e,f,inverse:()=>({a:1/a,d:1/d,e:-e/a,f:-f/d})};
  };
  svg.createSVGPoint=()=>({matrixTransform({a,d,e,f}){return {x:this.x*a+e,y:this.y*d+f}}});
  return scrolls;
}

test('score zoom controls batch fast updates and preserve the viewed measure after reflow', () => {
  const editor=createEditor(),scrolls=mockScoreViewport(editor,605,180);
  editor.run("sheetNotes=[{id:'late',beat:20,step:2,durationBeats:1,baseBeats:1}];renderSheetStaff();");
  const before=editor.run('sheetDisplayLayout()');
  editor.viewport.scrollTop=before.height+before.top-50;
  const anchorBefore=editor.run("sheetFindZoomAnchor(document.querySelector('#sheet-staff'),sheetDisplayLayout())");
  editor.press('zoom-in');
  editor.press('zoom-in');
  assert.equal(editor.control('zoom-value').textContent,'110%');
  assert.equal(editor.run('sheetDisplayLayout().zoom'),1,'SVG redraw waits for the next frame');
  editor.flushRenderFrame();
  const after=editor.run('sheetDisplayLayout()');
  const anchorAfter=editor.run("sheetFindZoomAnchor(document.querySelector('#sheet-staff'),sheetDisplayLayout())");
  assert.equal(after.zoom,1.1);
  assert.ok(after.measuresPerSystem<before.measuresPerSystem,'measures wrap at the new scale');
  assert.equal(Math.floor(anchorAfter.beat/after.measureBeats),Math.floor(anchorBefore.beat/before.measureBeats));
  assert.equal(scrolls.length,1,'one scroll adjustment for the two clicks');

  editor.press('zoom-reset');
  editor.flushRenderFrame();
  assert.equal(editor.run('sheetDisplayLayout().zoom'),.85);
  assert.equal(editor.control('zoom-reset').disabled,true);
  editor.input('zoom',50).fire('input');
  editor.flushRenderFrame();
  assert.equal(editor.control('zoom-out').disabled,true);
  assert.equal(editor.control('zoom-in').disabled,false);
});

test('playback follows a wide score, respects manual scrolling, and stays inside the last bar', async () => {
  const editor = createEditor();
  const scrolls = mockScoreViewport(editor, 190, 168);
  const pageScrolls = [];
  editor.viewport.scrollIntoView = options => pageScrolls.push({ ...options });
  editor.run(`
    globalThis.innerHeight = 100;
    sheetNotes = [
      {id:'a',beat:0,step:0,durationBeats:1,baseBeats:1},
      {id:'b',beat:3,step:1,durationBeats:.25,baseBeats:.25},
      {id:'c',beat:4,step:2,durationBeats:1,baseBeats:1},
      {id:'d',beat:7,step:4,durationBeats:1,baseBeats:1},
    ];
    renderSheetStaff();
  `);
  editor.press('play');
  await new Promise(resolve => setImmediate(resolve));
  editor.advancePlayback(1350);
  assert.deepEqual(pageScrolls, [{ block: 'nearest', inline: 'nearest', behavior: 'smooth' }]);
  assert.ok(scrolls.some(scroll => scroll.left > 0 && scroll.behavior === 'smooth'));
  const beforeManual = scrolls.length;

  editor.viewport.fire('wheel');
  editor.advancePlayback(2450);
  assert.equal(scrolls.length, beforeManual, 'automatic following pauses after user scrolling');

  editor.run("globalThis.matchMedia = query => ({matches: query === '(prefers-reduced-motion: reduce)'});");
  editor.advancePlayback(3500);
  assert.ok(scrolls.slice(beforeManual).some(scroll => scroll.top > 0 && scroll.behavior === 'auto'));
  assert.equal(pageScrolls.length, 1, 'the enclosing page scrolls only once');

  const lastLayout = editor.run('sheetDisplayLayout()');
  editor.advancePlayback(4080);
  assert.ok(editor.run('sheetPlaybackSession.writtenBeat') < 8);
  assert.equal(editor.run('sheetPlaybackSession.measureFollow.measure'), 1);
  assert.ok(scrolls.every(scroll => scroll.top < lastLayout.height * 2 * lastLayout.zoom));
  editor.advancePlayback();
  assert.equal(editor.run('sheetPlaybackSession'), null);
});

test('sheet editor wraps staff systems and preserves a two-voice composition with repeat endings', async () => {
  const editor = createEditor();
  const { run, svg, viewport, input, toggle, press, pointer, notes, systems } = editor;
  assert.equal(run('sheetStaffGeometry().measuresPerSystem'), 4);
  assert.equal(systems().length, 1);
  viewport.clientWidth = 390;
  input('zoom', 100).fire('input');
  editor.flushRenderFrame();
  assert.equal(run('sheetStaffGeometry().measuresPerSystem'), 1);
  assert.equal(systems().length, 2);

  pointer(4, 4, 'pointermove');
  assert.equal(svg.querySelector('#sheet-note-preview').attrs.visibility, 'visible');
  assert.equal(svg.querySelector('#sheet-note-preview').querySelector('text').textContent, 'B4');
  pointer(4, 4);
  assert.equal(notes()[0].beat, 4);
  assert.equal(notes()[0].step, 4);
  assert.equal(systems().length, 3);
  assert.ok(systems()[1].find(element => element.dataset.sheetNoteId === notes()[0].id));

  toggle('repeat-end', true);
  input('ending', 1);
  press('apply-measure');
  assert.equal(notes()[0].repeatEnd, true);
  assert.equal(notes()[0].ending, 1);
  pointer(8, 5);
  input('ending', 2);
  press('apply-measure');
  assert.equal(notes()[1].ending, 2);
  pointer(0, 1);
  toggle('repeat-start', true);
  press('apply-measure');

  toggle('chord', true);
  pointer(2, 2);
  assert.equal(notes()[3].beat, 0);
  assert.equal(notes()[3].step, 2);
  assert.equal(notes()[3].durationBeats, notes()[2].durationBeats);
  toggle('chord', false);
  input('voice', 2);
  pointer(0, -2);
  assert.equal(notes()[4].voice, 2);
  assert.equal(notes()[4].beat, 0);

  press('save');
  const saved = notes();
  press('new');
  assert.equal(notes().length, 0);
  const reopen = editor.control('project-list').find(element => element.textContent === 'Open');
  assert.ok(reopen);
  reopen.fire('click');
  assert.deepEqual(notes(), saved);

  press('play');
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(run('sheetPlaybackSession && !sheetPlaybackSession.preparing'));
  assert.ok(editor.advancePlayback(), 'the cursor appears during playback');
  const starts = editor.audioEvents.filter(event => event.kind === 'start');
  assert.deepEqual(starts.map(({ time, midi }) => [time, midi]), [
    [0, 60], [0, 65], [0, 67], [2000, 71], [4000, 60], [4000, 65], [4000, 67], [6000, 72],
  ]);
  assert.equal(editor.audioEvents.filter(event => event.kind === 'stop').length, 8);
  assert.equal(run('sheetPlaybackSession'), null);
  assert.equal(svg.querySelector('#sheet-playhead').attrs.visibility, 'hidden');
});

test('clef changes and undo/redo preserve the written pitch', () => {
  const { run, input, press, pointer, notes } = createEditor();
  pointer(0, -2);
  assert.equal(run('sheetResolveNotes()[0].midi'), 60);
  assert.equal(notes()[0].step, -2);
  input('clef', 'bass').fire('input');
  assert.equal(notes()[0].step, 10);
  assert.equal(run('sheetResolveNotes()[0].label'), 'C4');
  press('undo');
  assert.equal(run('sheetClef()'), 'treble');
  assert.equal(notes()[0].step, -2);
  press('redo');
  assert.equal(run('sheetClef()'), 'bass');
  assert.equal(notes()[0].step, 10);
  assert.equal(run('sheetResolveNotes()[0].midi'), 60);
});

test('a resize before redraw still places the note on the displayed measure and line', () => {
  const { run, svg, viewport, notes } = createEditor();
  const displayed = run('sheetStaffGeometry()');
  const x = run('sheetBeatToX(4.5)');
  const y = displayed.bottom - displayed.stepHeight*10;
  viewport.clientWidth = 390;

  svg.fire('pointermove', {clientX:x*scaleX+offsetX,clientY:y*scaleY+offsetY});
  const preview = svg.querySelector('#sheet-note-preview');
  assert.equal(preview.attrs.visibility,'visible');
  assert.equal(preview.querySelector('text').textContent,'A5');
  svg.fire('click', {clientX:x*scaleX+offsetX,clientY:y*scaleY+offsetY});
  assert.equal(notes()[0].beat,4.5);
  assert.equal(notes()[0].step,10);
});

test('editing ledger notes keeps the staff position and system height stable', () => {
  const { run, press, pointer, notes } = createEditor();
  const initial = run('sheetDisplayLayout()');
  pointer(0,14);
  pointer(1,-6);
  assert.deepEqual(notes().map(note=>note.step),[14,-6]);
  assert.equal(run('sheetDisplayLayout().bottom'),initial.bottom);
  assert.equal(run('sheetDisplayLayout().height'),initial.height);

  run("sheetNotes.push({id:'extreme',beat:2,step:20,durationBeats:1}); renderSheetStaff(); selectSheetNote('extreme');");
  const expanded = run('sheetDisplayLayout()');
  press('delete-note');
  assert.equal(run('sheetDisplayLayout().bottom'),expanded.bottom);
  assert.equal(run('sheetDisplayLayout().height'),expanded.height);
  press('new');
  assert.equal(run('sheetDisplayLayout().bottom'),initial.bottom);
});

test('time signatures are centered in the staff halves and stay before the first barline', () => {
  const { input, systems, viewport } = createEditor();
  viewport.clientWidth = 600;
  input('key-signature', 'C#').fire('input');

  for (const meter of ['2/2', '2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8', '12/16']) {
    input('time-signature', meter).fire('input');
    for (const system of systems()) {
      const lines = system.findAll(element => element.classes.has('sheet-staff-line')).map(line => Number(line.attrs.y1));
      const digits = system.findAll(element => element.classes.has('sheet-time-symbol'));
      assert.deepEqual(digits.map(digit => digit.textContent), meter.split('/'));
      assert.deepEqual(digits.map(digit => Number(digit.attrs.y)), [lines[1], lines[3]]);
      assert.equal(digits[0].attrs.x, digits[1].attrs.x);
      const firstBarline = system.find(element => element.classes.has('sheet-bar-line'));
      assert.ok(Number(digits[0].attrs.x) + 22 < Number(firstBarline.attrs.x1));
      for (const digit of digits) {
        assert.equal(digit.attrs['dominant-baseline'], 'central');
        if (digit.textContent.length > 1) assert.equal(digit.attrs.textLength, '38');
      }
    }
  }
});

test('compact spacing leaves room for ledger ink and keys with seven accidentals', () => {
  const { run, input, systems } = createEditor();
  const compact = run('sheetDisplayLayout()');
  assert.ok(compact.left < 150);
  assert.ok(compact.height < 310);
  assert.ok(run('sheetStepToY(sheetDisplayLayout().maxStep,sheetDisplayLayout())') >= 55);
  assert.ok(compact.height-run('sheetStepToY(sheetDisplayLayout().minStep,sheetDisplayLayout())') >= 40);

  input('key-signature', 'C#').fire('input');
  input('time-signature', '12/8').fire('input');
  const expanded = run('sheetDisplayLayout()');
  const marks = systems()[0].findAll(node => node.classes.has('sheet-key-symbol'));
  assert.equal(marks.length, 7);
  assert.equal(expanded.left - expanded.signatureX, 46);
  assert.ok(Number(marks.at(-1).attrs.x) < expanded.signatureX - 19);
});

test('wide drum labels at the right edge remain inside the score before and after placement', () => {
  const { run, input, pointer, systems, svg } = createEditor();
  input('instrument', 'drums').fire('change');
  input('duration', .125);
  for(const beat of [4,8])pointer(beat,1);
  const layout = run('sheetDisplayLayout()');
  const beat = layout.measureBeats * layout.measuresPerSystem - .125;
  const noteX = run(`sheetBeatToX(${beat},sheetDisplayLayout())`);
  pointer(beat, 0, 'pointermove');
  const ghost = svg.querySelector('#sheet-note-preview');
  const ghostLabel = ghost.querySelector('text');
  assert.equal(ghostLabel.textContent, 'Closed hi-hat');
  assert.ok(Number(ghostLabel.attrs.x) < 0);
  pointer(beat, 0);
  const label = systems()[0].find(node => node.dataset.sheetNoteId===run('sheetNotes.at(-1).id'))
    .find(node => node.classes.has('sheet-note-label-bg'));
  assert.ok(Number(label.attrs.x) < noteX);
  assert.ok(Number(label.attrs.x) + Number(label.attrs.width) <= layout.width - 6);
});

test('symbol buttons enter written rhythms, show selected notation, and disable accidentals for rests', () => {
  const { control, notes, pointer, run } = createEditor();
  const tools=control('symbol-tools');
  const button=name=>tools.find(item=>item.tag==='button'&&item.attrs['aria-label']===name);
  const pressed=name=>button(name).attrs['aria-pressed']==='true';
  assert.equal(tools.hidden,false);
  assert.ok(pressed('Quarter note'));
  assert.ok(pressed('No dots'));
  assert.equal(button('Thirty-second note').querySelector('svg').children.length,5);

  button('Half note').fire('click');
  button('Single dot').fire('click');
  button('Sharp').fire('click');
  pointer(0,2);
  const [pitched]=notes();
  assert.equal(pitched.durationBeats,3);
  assert.equal(pitched.accidental,'sharp');

  button('Thirty-second note').fire('click');
  button('No dots').fire('click');
  button('Place a rest').fire('click');
  assert.ok(pressed('Place a rest'));
  assert.ok(button('Sharp').disabled);
  pointer(3,0);
  assert.equal(notes()[1].durationBeats,.125);
  assert.ok(notes()[1].rest);

  button('Place a rest').fire('click');
  run(`selectSheetNote('${pitched.id}')`);
  assert.ok(pressed('Half note'));
  assert.ok(pressed('Single dot'));
  assert.ok(pressed('Sharp'));
  assert.ok(!button('Sharp').disabled);
});

test('tie and slur controls are accessible above the staff and retain their editing workflow', () => {
  const { control, notes, pointer, press, run } = createEditor();
  for (const id of ['tie','slur','remove-links']) {
    assert.ok(html.indexOf(`id="sheet-${id}"`) < html.indexOf('id="sheet-staff"'));
  }
  pointer(0,3);
  pointer(1,3);
  const [first,second]=notes();
  run(`selectSheetNote('${first.id}')`);
  press('tie');
  assert.equal(control('tie').attrs['aria-pressed'],'true');
  assert.equal(control('link-hint').hidden,false);
  run(`sheetSelectOrLink('${second.id}')`);
  assert.equal(notes()[0].tieTo,second.id);
  assert.equal(control('link-hint').hidden,true);

  run(`selectSheetNote('${first.id}')`);
  press('slur');
  assert.equal(control('slur').attrs['aria-pressed'],'true');
  press('remove-links');
  assert.equal(control('slur').attrs['aria-pressed'],'false');
});

test('white paper view persists outside the score and keeps the same coordinates and print output', () => {
  const { control, notes, pointer, press, run, storage, svg, viewport } = createEditor();
  pointer(0,-2);
  const originalNotes=notes(),originalViewBox=svg.attrs.viewBox;
  const toggle=control('paper-view');
  assert.equal(toggle.checked,false);
  toggle.checked=true;
  toggle.fire('change');
  assert.ok(viewport.classes.has('sheet-white-paper'));
  assert.equal(svg.attrs.viewBox,originalViewBox);
  assert.deepEqual(notes(),originalNotes);
  assert.equal(storage.get('instrument-testing-sheet-paper-v1'),'true');
  assert.equal(storage.has('instrument-testing-sheet-projects-v1'),false);

  const paperReload=createEditor({storage});
  assert.ok(paperReload.control('paper-view').checked);
  assert.ok(paperReload.viewport.classes.has('sheet-white-paper'));
  assert.equal(paperReload.svg.attrs.viewBox,originalViewBox);
  const printable=run('sheetBuildPrintPages()');
  assert.ok(printable.children[0].classes.has('sheet-printed-system'));
  assert.ok(!printable.children[0].classes.has('sheet-white-paper'));

  press('new');
  assert.ok(viewport.classes.has('sheet-white-paper'));
  toggle.checked=false;
  toggle.fire('change');
  assert.ok(!viewport.classes.has('sheet-white-paper'));
  assert.equal(storage.get('instrument-testing-sheet-paper-v1'),'false');
});

test('pausing and stopping release the current voice and cancel later notes', async () => {
  const editor = createEditor();
  editor.pointer(0, 0);
  editor.pointer(1, 1);
  editor.press('play');
  await new Promise(resolve => setImmediate(resolve));
  editor.advancePlayback(200);
  editor.press('pause');
  assert.deepEqual(editor.audioEvents.map(({ kind, time, midi }) => [kind, time, midi]), [
    ['start', 0, 64], ['stop', 200, 64],
  ]);
  editor.advancePlayback(250);
  editor.press('play');
  await new Promise(resolve => setImmediate(resolve));
  editor.advancePlayback(350);
  editor.press('stop');
  editor.advancePlayback(1200);
  assert.deepEqual(editor.audioEvents.map(({ kind, time, midi }) => [kind, time, midi]), [
    ['start', 0, 64], ['stop', 200, 64], ['start', 250, 64], ['stop', 350, 64],
  ]);
  assert.equal(editor.svg.querySelector('#sheet-playhead').attrs.visibility, 'hidden');
});

test('staccato releases its highlight and readout during silence', async () => {
  const { control, input, press, pointer, advancePlayback, svg } = createEditor();
  pointer(0,0);
  input('articulation','staccato');
  press('apply-expression');
  pointer(2,1);
  press('play');
  await new Promise(resolve => setImmediate(resolve));
  advancePlayback(100);
  assert.equal(control('current-note').textContent,'Playing E4');
  advancePlayback(400);
  assert.equal(svg.findAll(node=>node.classes.has('playing')).length,0);
  assert.equal(control('current-note').textContent,'Playing sheet');
});

test('a late timer skips notes that already ended instead of attacking them together', async () => {
  const { press, pointer, advancePlayback, audioEvents } = createEditor();
  pointer(0,0);
  pointer(1,1);
  pointer(2,2);
  press('play');
  await new Promise(resolve => setImmediate(resolve));
  advancePlayback(1050,{late:true});
  assert.deepEqual(audioEvents.filter(event=>event.kind==='start').map(event=>event.midi),[67]);
});

test('Stop cuts an active percussion voice after its written note has ended', async () => {
  const { input, press, pointer, advancePlayback, audioEvents } = createEditor();
  input('instrument','drums').fire('change');
  input('duration',.125);
  pointer(0,0);
  pointer(2,1);
  press('play');
  await new Promise(resolve => setImmediate(resolve));
  advancePlayback(100);
  press('stop');
  assert.deepEqual(audioEvents.map(({kind,time})=>[kind,time]),[['start',0],['stop',100]]);
});

test('a tie attacks once, highlights each member, and leaves the following rest silent', async () => {
  const { run, press, advancePlayback, audioEvents, control, svg } = createEditor();
  run(`sheetNotes=[
    {id:'first',beat:0,step:0,durationBeats:1,tieTo:'second'},
    {id:'second',beat:1,step:0,durationBeats:1},
    {id:'rest',beat:2,step:0,durationBeats:1,rest:true}
  ]; renderSheetStaff();`);
  press('play');
  await new Promise(resolve => setImmediate(resolve));
  advancePlayback(650);
  assert.deepEqual(svg.findAll(node=>node.classes.has('playing')).map(note=>note.dataset.sheetNoteId),['second']);
  advancePlayback(1250);
  assert.equal(control('current-note').textContent,'Rest');
  assert.deepEqual(audioEvents.map(({kind,time,midi})=>[kind,time,midi]),[['start',0,64],['stop',1000,64]]);
  advancePlayback();
});

test('a MusicXML read cannot replace a saved score opened while the file was loading', async () => {
  const late={title:'Late file',instrument:'piano',notes:[],timeSignature:'4/4'};
  let parseCount=0;
  const editor=createEditor({musicXml:{importProject(){parseCount++;return late}}});
  editor.pointer(0,0);
  editor.input('title','Saved score');
  editor.press('save');
  editor.press('new');
  let resolveFile;
  const clean=editor.run('sheetImportMusicXML')({size:35,text:()=>new Promise(resolve=>{resolveFile=resolve})});
  editor.control('project-list').find(node=>node.textContent==='Open').fire('click');
  resolveFile('<score-partwise/>');
  await clean;
  assert.equal(parseCount,0);
  assert.equal(editor.control('title').value,'Saved score');
  assert.equal(editor.notes().length,1);
});

test('an unreadable file reports the problem and leaves the sheet intact', async () => {
  const editor=createEditor();
  editor.pointer(0,0);
  const before=editor.notes();
  await editor.run('sheetImportMusicXML')({size:35,text:async()=>{throw new Error('File read failed')}});
  assert.match(editor.control('status').textContent,/Could not import MusicXML.*File read failed/);
  assert.deepEqual(editor.notes(),before);
});

test('saving keeps unrecognized projects and leaves an unreadable store untouched', () => {
  const editor=createEditor();
  const key=editor.run('sheetProjectsStorageKey');
  const old={id:'old',instrument:'old-instrument',notes:[{legacyMark:'retain'}]};
  editor.storage.set(key,JSON.stringify([old]));
  editor.pointer(0,0);
  editor.press('save');
  assert.deepEqual(JSON.parse(editor.storage.get(key)).find(project=>project.id==='old'),old);
  editor.storage.set(key,'incomplete legacy data');
  editor.press('save');
  assert.equal(editor.storage.get(key),'incomplete legacy data');
  assert.match(editor.control('status').textContent,/existing sheet data could not be read/);
});

test('print systems use the score and stay the same when display zoom changes', () => {
  const editor=createEditor();
  editor.pointer(0,0);
  editor.pointer(4,1);
  editor.pointer(8,2);
  editor.pointer(12,3);
  const description=()=>{
    const pages=editor.run('sheetBuildPrintPages()');
    return pages.children.map(system=>({
      viewBox:system.attrs.viewBox,
      measures:system.findAll(node=>node.classes.has('sheet-measure-number')).map(node=>node.textContent),
      notes:system.findAll(node=>node.classes.has('sheet-note')).length,
    }));
  };
  const before=description();
  assert.deepEqual(before.map(system=>system.notes),[3,1]);
  editor.viewport.clientWidth=600;
  editor.input('zoom',150).fire('input');
  editor.flushRenderFrame();
  assert.equal(editor.run('sheetDisplayLayout().measuresPerSystem'),1);
  assert.deepEqual(description(),before);
});

test('the ghost and committed ledger note use identical marking positions', () => {
  const editor=createEditor();
  editor.input('duration',.5);
  editor.input('dots',2);
  editor.input('accidental','sharp');
  editor.pointer(0,-2,'pointermove');
  const ghost=editor.svg.querySelector('#sheet-note-preview');
  const shape=(group,selector)=>group.findAll(element=>element.classes.has(selector));
  const start=shape(ghost,'sheet-notehead')[0];
  assert.equal(shape(ghost,'sheet-accidental-symbol')[0].textContent,'♯');
  assert.equal(shape(ghost,'sheet-augmentation-dot').length,2);
  const relativePositions=(group,head,selector)=>shape(group,selector).map(dot=>[
    Number(dot.attrs.cx)-Number(head.attrs.cx),Number(dot.attrs.cy)-Number(head.attrs.cy),
  ]);
  const offsets=relativePositions(ghost,start,'sheet-augmentation-dot');
  editor.pointer(0,-2);
  const committed=editor.svg.find(element=>element.dataset.sheetNoteId===editor.notes()[0].id);
  const end=shape(committed,'sheet-notehead')[0];
  assert.deepEqual(relativePositions(committed,end,'sheet-augmentation-dot'),offsets);
  assert.equal(shape(committed,'sheet-ledger-line').length,1);
  assert.equal(editor.run('sheetResolveNotes()[0].label'),'C♯4');
});

test('notes crossing a barline engrave tied pieces and play as one held note', async () => {
  const editor=createEditor();
  editor.pointer(3.5,0);
  const note=editor.notes()[0];
  assert.equal(note.durationBeats,1);
  const groups=editor.svg.findAll(node=>node.dataset.sheetNoteId===note.id);
  assert.deepEqual(groups.map(node=>[node.attrs['data-sheet-fragment-beat'],node.attrs['data-sheet-fragment-end']]),[['3.5','4'],['4','4.5']]);
  assert.ok(editor.svg.find(node=>node.classes.has('sheet-tie')));
  editor.press('play');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(1900);
  assert.deepEqual(groups.map(node=>node.classes.has('playing')),[true,false]);
  editor.advancePlayback(2150);
  assert.deepEqual(groups.map(node=>node.classes.has('playing')),[false,true]);
  editor.advancePlayback();
  assert.deepEqual(editor.audioEvents.map(({kind,time,midi})=>[kind,time,midi]),[['start',1750,64],['stop',2250,64]]);
});

test('rests crossing barlines are split silently without a tie', () => {
  const editor=createEditor();
  editor.toggle('place-rest',true);
  editor.pointer(3.5,4);
  const pieces=editor.svg.findAll(node=>node.dataset.sheetNoteId===editor.notes()[0].id);
  assert.equal(pieces.length,2);
  assert.ok(pieces.every(node=>node.find(mark=>mark.classes.has('sheet-rest-glyph'))));
  assert.equal(editor.svg.find(node=>node.classes.has('sheet-tie')),null);
});

test('entry and duration changes reject overlaps within a voice, including across barlines', () => {
  const editor=createEditor();
  editor.pointer(3.5,0);
  editor.pointer(4.25,2);
  assert.equal(editor.notes().length,1);
  assert.match(editor.control('status').textContent,/overlaps/);
  editor.input('voice',2);
  editor.pointer(4.25,2);
  assert.equal(editor.notes().length,2);
  editor.input('voice',1);
  editor.pointer(4.5,4);
  const first=editor.notes()[0];
  editor.run('selectSheetNote')(first.id);
  editor.input('duration',2);
  editor.press('apply-note');
  assert.equal(editor.notes()[0].durationBeats,1);
  assert.match(editor.control('status').textContent,/would overlap/);
});

test('the selected measure counts chord beats once and crossing notes in both measures', () => {
  const editor=createEditor();
  const count=()=>editor.control('measure-count').textContent;
  assert.match(count(),/Measure 1 · Voice 1 0\/4 · Voice 2 0\/4/);
  editor.pointer(3.5,0);
  editor.pointer(3.5,2);
  assert.match(count(),/Measure 1 · Voice 1 0.5\/4/);
  editor.input('voice',2);
  editor.pointer(4,4);
  assert.match(count(),/Measure 2 · Voice 1 0.5\/4 · Voice 2 1\/4/);
  editor.input('duration',.5);
  editor.press('apply-note');
  assert.match(count(),/Voice 1 0.5\/4 · Voice 2 0.5\/4/);
  editor.press('undo');
  assert.match(count(),/Voice 1 0.5\/4 · Voice 2 1\/4/);
  const number=editor.svg.find(node=>node.attrs['data-sheet-measure']==='0');
  number.fire('click',{stopPropagation(){}});
  assert.match(count(),/Measure 1 · Voice 1 0.5\/4 · Voice 2 0\/4/);
});

test('the measure counter follows the written unit in 6/8', () => {
  const editor=createEditor();
  editor.input('time-signature','6/8').fire('input');
  editor.pointer(0,0);
  assert.match(editor.control('measure-count').textContent,/Voice 1 2\/6 · Voice 2 0\/6 eighth notes/);
});

test('Play from note starts its chord while Play from measure starts at the barline', async () => {
  const editor=createEditor();
  assert.equal(editor.control('play-from-note').disabled,true);
  assert.equal(editor.control('play-from-measure').disabled,true);
  editor.pointer(0,0);
  editor.pointer(4,2);
  editor.pointer(5,4);
  editor.pointer(5,6);
  const attacks=()=>editor.audioEvents.filter(event=>event.kind==='start').map(({time,midi})=>[time,midi]);

  editor.press('play-from-note');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(40);
  assert.deepEqual(attacks(),[[0,71],[0,74]]);
  assert.equal(editor.control('current-note').textContent,'Playing B4 + D5');

  const measure=editor.svg.find(node=>node.attrs['data-sheet-measure']==='1');
  measure.fire('click',{stopPropagation(){}});
  assert.equal(editor.control('play-from-note').disabled,true);
  editor.press('play-from-measure');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(80);
  assert.deepEqual(attacks(),[[0,71],[0,74],[40,67]]);
  assert.equal(editor.control('current-note').textContent,'Playing G4');
});

test('starting at a selected continuation highlights only that fragment and plays its remaining duration', async () => {
  const editor=createEditor();
  editor.pointer(3.5,0);
  const fragments=editor.svg.findAll(node=>node.dataset.sheetNoteId===editor.notes()[0].id);
  fragments[1].fire('keydown',{key:'Enter',stopPropagation(){}});
  editor.press('play-from-note');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(25);
  assert.deepEqual(fragments.map(fragment=>fragment.classes.has('playing')),[false,true]);
  assert.equal(editor.svg.querySelector('#sheet-playhead').attrs.visibility,'visible');
  editor.advancePlayback();
  assert.deepEqual(editor.audioEvents.map(({kind,time,midi})=>[kind,time,midi]),[['start',0,64],['stop',250,64]]);
});

test('Play from a rest is silent and Resume keeps the selected position and tempo', async () => {
  const editor=createEditor();
  editor.pointer(0,0);
  editor.toggle('place-rest',true);
  editor.pointer(4,4);
  editor.toggle('place-rest',false);
  editor.pointer(5,1);
  editor.run('sheetNotes[0].tempo=60');
  const rest=editor.notes().find(note=>note.rest);
  editor.svg.find(node=>node.dataset.sheetNoteId===rest.id).fire('keydown',{key:'Enter',stopPropagation(){}});
  editor.press('play-from-note');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(250);
  assert.equal(editor.control('current-note').textContent,'Rest');
  assert.deepEqual(editor.audioEvents,[]);
  editor.press('pause');
  editor.advancePlayback(400);
  editor.press('play');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback();
  assert.deepEqual(editor.audioEvents.map(({kind,time,midi})=>[kind,time,midi]),[['start',1150,65],['stop',2150,65]]);
});

test('C through B enter written notes using the current duration and key signature', () => {
  const editor=createEditor();
  editor.input('key-signature','G').fire('input');
  editor.input('duration',.5);
  editor.input('dots',1);
  for(const key of 'cDeFgAb')assert.equal(editor.keydown(key),true);
  assert.deepEqual(editor.notes().map(note=>note.beat),[0,.75,1.5,2.25,3,3.75,4.5]);
  assert.ok(editor.notes().every(note=>note.durationBeats===.75));
  assert.deepEqual(Array.from(editor.run('sheetResolveNotes().map(note=>note.label)')),['C4','D4','E4','F♯4','G4','A4','B4']);
  assert.match(editor.control('current-note').textContent,/Added B4.*Dotted eighth/);
});

test('keyboard entry starts in the selected bar and leaves existing voices and beats in place', () => {
  const editor=createEditor();
  editor.input('clef','bass').fire('input');
  editor.pointer(5,0);
  editor.svg.find(node=>node.attrs['data-sheet-measure']==='1').fire('click',{stopPropagation(){}});
  editor.keydown('c');
  editor.keydown('d');
  editor.input('voice',2);
  editor.keydown('e');
  assert.deepEqual(editor.notes().map(note=>[note.beat,note.voice]),[[5,1],[4,1],[6,1],[4,2]]);
  assert.deepEqual(Array.from(editor.run('sheetResolveNotes().map(note=>note.label)')),['C3','E3','G2','D3']);
  editor.press('undo');
  assert.deepEqual(editor.notes().map(note=>note.beat),[5,4,6]);
  editor.press('new');
  editor.keydown('c');
  assert.equal(editor.notes()[0].beat,0);
  assert.equal(editor.run('sheetResolveNotes()[0].label'),'C4');
});

test('keyboard entry leaves form inputs, shortcuts, and other modes alone', () => {
  const editor=createEditor();
  assert.equal(editor.keydown('c',{target:{closest:()=>({})}}),false);
  assert.equal(editor.keydown('c',{ctrlKey:true}),false);
  assert.equal(editor.keydown('d',{metaKey:true}),false);
  assert.equal(editor.keydown('e',{altKey:true}),false);
  assert.equal(editor.keydown('f',{isComposing:true}),false);
  assert.equal(editor.keydown('g',{defaultPrevented:true}),false);
  editor.keydown('a',{repeat:true});
  editor.toggle('eraser',true);
  editor.keydown('b');
  editor.toggle('eraser',false);
  editor.composer.classList.add('hidden');
  assert.equal(editor.keydown('a'),false);
  assert.deepEqual(editor.notes(),[]);
});

test('the six duration shortcuts update the entry tool and notation buttons without rewriting a note', () => {
  const editor=createEditor();
  const lengths=[4,2,1,.5,.25,.125];
  const tools=editor.control('symbol-tools');
  editor.keydown('c');
  for(const [index,length] of lengths.entries()){
    const shortcut=String(index+1);
    assert.equal(editor.keydown(shortcut),true);
    assert.equal(editor.control('duration').value,String(length));
    const button=tools.find(item=>item.attrs['aria-keyshortcuts']===shortcut);
    assert.equal(button.attrs['aria-pressed'],'true');
    assert.equal(editor.notes()[0].durationBeats,1);
    editor.keydown('d');
    assert.equal(editor.notes().at(-1).durationBeats,length);
  }
  assert.equal(editor.keydown('1',{target:{closest:()=>({})}}),false);
  assert.equal(editor.keydown('1',{ctrlKey:true}),false);
  assert.equal(editor.control('duration').value,'0.125');
});

test('octave arrows and buttons set the written pitch, clamp limits, and reset for a new sheet', () => {
  const editor=createEditor();
  const octave=()=>editor.control('entry-octave').textContent;
  assert.equal(octave(),'Octave 4');
  editor.input('clef','bass').fire('input');
  assert.equal(octave(),'Octave 3');
  editor.keydown('c');
  editor.keydown('ArrowUp');
  editor.keydown('d');
  editor.press('octave-down');
  editor.keydown('e');
  assert.deepEqual(Array.from(editor.run('sheetResolveNotes().map(note=>note.label)')),['C3','D4','E3']);
  for(let n=0;n<12;n++)editor.keydown('ArrowUp');
  assert.equal(octave(),'Octave 7');
  assert.equal(editor.control('octave-up').disabled,true);
  for(let n=0;n<12;n++)editor.keydown('ArrowDown');
  assert.equal(octave(),'Octave 1');
  assert.equal(editor.control('octave-down').disabled,true);
  editor.keydown('ArrowUp',{repeat:true});
  editor.keydown('ArrowUp',{target:{closest:()=>({})}});
  assert.equal(octave(),'Octave 1');
  editor.press('new');
  assert.equal(octave(),'Octave 4');
});

test('the optional entry piano writes the selected exact pitches and auditions without game judging', async () => {
  const editor=createEditor();
  const piano=editor.control('entry-piano'),keyboard=editor.control('piano-keys');
  assert.equal(keyboard.children.length,0);
  assert.ok(!piano.open);
  editor.input('key-signature','G').fire('input');
  editor.keydown('4');
  piano.open=true;
  piano.fire('toggle');
  const key=midi=>keyboard.find(button=>button.attrs['data-midi']===String(midi));
  assert.equal(keyboard.children.length,12);
  assert.equal(key(65).textContent,'F4');
  assert.equal(key(66).textContent,'F♯4');
  key(65).fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(125);
  key(66).fire('click');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(editor.notes().map(note=>[note.beat,note.durationBeats,note.accidental]),[[0,.5,'natural'],[.5,.5,'sharp']]);
  assert.deepEqual(Array.from(editor.run('sheetResolveNotes().map(note=>note.midi)')),[65,66]);
  assert.deepEqual(editor.audioEvents.filter(event=>event.kind==='start').map(({midi,instrument,judge})=>[midi,instrument,judge]),[[65,'piano',false],[66,'piano',false]]);
  piano.open=false;
  piano.fire('toggle');
  assert.deepEqual(editor.audioEvents.filter(event=>event.kind==='stop').map(event=>event.midi),[65,66]);
});

test('entry piano follows the chosen octave and flats and cancels a preview when closed', async () => {
  const editor=createEditor();
  const piano=editor.control('entry-piano'),keyboard=editor.control('piano-keys');
  piano.open=true;
  piano.fire('toggle');
  editor.input('key-signature','F').fire('input');
  editor.keydown('ArrowUp');
  const flat=keyboard.find(button=>button.attrs['data-midi']==='82');
  assert.equal(flat.textContent,'B♭5');
  editor.toggle('place-rest',true);
  flat.fire('click');
  assert.equal(editor.notes()[0].rest,false);
  assert.equal(editor.notes()[0].accidental,'none');
  assert.equal(editor.run('sheetResolveNotes()[0].label'),'B♭5');
  piano.open=false;
  piano.fire('toggle');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(editor.audioEvents,[]);
});

test('entry and playback tools precede the staff while optional notation follows it', () => {
  const position=id=>html.indexOf(`id="${id}"`);
  assert.ok(position('sheet-duration')>0&&position('sheet-duration')<position('sheet-staff'));
  assert.ok(position('sheet-play')>0&&position('sheet-play')<position('sheet-staff'));
  assert.ok(position('sheet-clef')>position('sheet-staff'));
  assert.ok(position('sheet-print')>position('sheet-staff'));
});

test('multiple measures share a staff and dense beats use the same forward and inverse positions', () => {
  const editor=createEditor();
  editor.viewport.clientWidth=1080;
  editor.input('zoom',100).fire('input');
  editor.flushRenderFrame();
  assert.equal(editor.run('sheetDisplayLayout().measuresPerSystem'),4);
  editor.input('duration',.125);
  editor.pointer(0,0);
  editor.pointer(.125,1);
  editor.pointer(.25,2);
  editor.pointer(4,3);
  editor.pointer(8,3);
  editor.pointer(12,4);
  const positions=editor.run(`[0,.125,.25,4,12].map(beat=>{
    const layout=sheetDisplayLayout(),measure=sheetMeasureIndex(beat,layout.measureBeats),x=sheetBeatToX(beat,layout);
    return [x,sheetXToBeat(x,measure,layout),sheetBeatSystem(beat,layout)];
  })`);
  assert.ok(positions[1][0]-positions[0][0]>=24);
  assert.ok(positions[2][0]-positions[1][0]>=24);
  assert.deepEqual(Array.from(positions,item=>item[1]),[0,.125,.25,4,12]);
  assert.deepEqual(Array.from(positions,item=>item[2]),[0,0,0,0,0]);
  assert.deepEqual(editor.notes().map(note=>note.beat),[0,.125,.25,4,8,12]);
});

test('the editor extends a finished bar once and prints only measures containing music', () => {
  const editor=createEditor();
  const {run,systems,notes,pointer}=editor;
  assert.equal(run('sheetDisplayLayout().measureCount'),2);
  assert.equal(systems()[0].findAll(node=>node.attrs['data-sheet-measure']!==undefined).length,2);
  assert.equal(run('sheetSnapLocal({x:sheetDisplayLayout().width-10,y:sheetDisplayLayout().bottom},sheetDisplayLayout())'),null);
  pointer(4,4);
  assert.equal(notes().length,1);
  assert.equal(run('sheetDisplayLayout().measureCount'),3);
  const print=run('sheetBuildPrintPages()');
  assert.equal(print.findAll(node=>node.classes.has('sheet-measure-number')).length,2);
});

test('a dense onset previews at the final engraved coordinate', () => {
  const editor=createEditor();
  editor.input('duration',.125);
  editor.pointer(.125,0,'pointermove');
  const ghost=editor.svg.querySelector('#sheet-note-preview');
  assert.equal(ghost.attrs.visibility,'visible');
  const [x,y]=ghost.attrs.transform.match(/translate\(([^ ]+) ([^)]+)\)/).slice(1).map(Number);
  editor.pointer(.125,0);
  const id=editor.notes()[0].id;
  const head=editor.svg.find(node=>node.dataset.sheetNoteId===id).find(node=>node.classes.has('sheet-notehead'));
  assert.deepEqual([Number(head.attrs.cx),Number(head.attrs.cy)],[x,y]);
});

test('saved and reopened scores follow implied rests without saving or sounding them', async () => {
  const editor=createEditor();
  editor.pointer(0,0);
  const before=editor.notes();
  editor.press('save');
  const stored=JSON.parse(editor.storage.get(editor.run('sheetProjectsStorageKey')));
  assert.deepEqual(stored[0].notes,before);
  const conversion=script.slice(script.indexOf('function rhythmSongFromSheetProject('),script.indexOf('function rhythmSongForId('));
  editor.run(conversion);
  const rhythm=editor.run('rhythmSongFromSheetProject(loadSheetProjects()[0])');
  assert.equal(rhythm.sheetEndBeat,4);
  assert.deepEqual(Array.from(rhythm.sheetNotes,note=>note.midi),[64]);
  editor.press('new');
  editor.control('project-list').find(node=>node.textContent==='Open').fire('click');
  assert.deepEqual(editor.notes(),before);
  assert.ok(editor.svg.find(node=>node.classes.has('sheet-implicit-rest')));
  editor.press('play');
  await new Promise(resolve=>setImmediate(resolve));
  editor.advancePlayback(1500);
  assert.equal(editor.svg.querySelector('#sheet-playhead').attrs.visibility,'visible');
  assert.ok(editor.run('sheetPlaybackSession.writtenBeat')>2.9);
  assert.deepEqual(editor.audioEvents.map(({kind,time,midi})=>[kind,time,midi]),[['start',0,64],['stop',500,64]]);
  editor.advancePlayback();
  assert.equal(editor.control('current-note').textContent,'Playback complete');
});
