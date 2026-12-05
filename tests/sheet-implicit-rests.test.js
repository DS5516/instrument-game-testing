const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '..', 'outputs', 'script.js'), 'utf8');
const start = source.indexOf('const sheetProjectsStorageKey');
const end = source.indexOf('function recordCompositionEvent', start);
assert.ok(start >= 0 && end > start, 'sheet editor source block exists');
const editor = vm.runInNewContext(source.slice(start, end) + `
  ({sheetImplicitRests, sheetRenderImplicitRests, sheetMeasureUsage})
`, {
  document: {
    createElementNS: (_namespace, tag) => ({
      tag,
      attributes: {},
      children: [],
      append(...nodes) { this.children.push(...nodes); },
      setAttribute(name, value) { this.attributes[name] = String(value); },
    }),
  },
});

const note = (beat, durationBeats, voice = 1, rest = false) => Object.freeze({ beat, durationBeats, voice, rest });
const intervals = rests => Array.from(rests, rest => [rest.voice, rest.beat, rest.durationBeats]);

test('implicit rests fill only the gaps in each occupied voice and keep authored data intact', () => {
  const written = Object.freeze([note(.5, .5), note(.5, .5), note(1, 1, 1, true), note(2.5, 1), note(1, 1, 2)]);
  const before = JSON.stringify(written);
  assert.deepEqual(intervals(editor.sheetImplicitRests(written, '4/4')), [
    [1, 0, .5], [1, 2, .5], [1, 3.5, .5], [2, 0, 1], [2, 2, 2],
  ]);
  assert.equal(JSON.stringify(written), before);
  assert.equal(editor.sheetMeasureUsage(written, 0, 4, 1), 2.5);
  assert.equal(editor.sheetMeasureUsage(written, 0, 4, 2), 1);
});

test('cross-bar holds cover both measures and an empty music bar gets one centered measure rest', () => {
  const rests = editor.sheetImplicitRests([note(2, 2, 2), note(9, 1, 2)], '3/4');
  assert.deepEqual(intervals(rests), [[2, 0, 2], [2, 4, 2], [2, 6, 3], [2, 10, 2]]);
  assert.equal(rests[2].wholeMeasure, true);
  assert.equal(rests[2].baseBeats, 4);
  assert.equal(rests[2].step, 4);
  assert.ok(rests.every(rest => rest.beat < 12));
  assert.equal(editor.sheetImplicitRests([], '4/4').length, 0);
});

test('compound meter keeps the dotted beat and triplet gaps retain the proper written ratio', () => {
  const compound = editor.sheetImplicitRests([note(0, .5)], '6/8');
  assert.deepEqual(intervals(compound), [[1, .5, 1], [1, 1.5, 1.5]]);
  assert.equal(compound[1].baseBeats, 1);
  assert.equal(compound[1].dots, 1);
  const triplets = editor.sheetImplicitRests([note(1 / 3, 1 / 3)], '4/4');
  assert.equal(triplets[0].baseBeats, .5);
  assert.equal(triplets[0].triplet, true);
  assert.ok(Math.abs(triplets[0].durationBeats - 1 / 3) < 1e-7);
});

test('implicit rest signs use variable bar positions and never create selectable note targets', () => {
  const layout = {
    bottom: 140, stepHeight: 10, measureBeats: 3, measuresPerSystem: 2,
    boxes: [
      { x: 100, width: 220, beats: [0, 1, 3], offsets: [14, 90, 206] },
      { x: 320, width: 160, beats: [0, 3], offsets: [14, 146] },
    ],
  };
  const rests = editor.sheetImplicitRests([note(0, 1), note(6, 1)], '3/4');
  const drawn = [];
  editor.sheetRenderImplicitRests({ append: group => drawn.push(group) }, rests, layout, 0, true);
  assert.equal(drawn.length, 2);
  for (const group of drawn) {
    assert.equal(group.attributes['pointer-events'], 'none');
    assert.equal(group.attributes.tabindex, undefined);
    assert.equal(group.attributes['data-sheet-note-id'], undefined);
  }
  const partial = drawn[0].children[0], whole = drawn[1].children[0];
  assert.equal(Number(partial.attributes.x) + 8, 190);
  assert.equal(Number(whole.attributes.x) + 8, 400);
});
