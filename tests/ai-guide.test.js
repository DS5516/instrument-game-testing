const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { answerQuestion } = require('../outputs/ai-guide.js');
const { generateMelody, editorLink } = require('../outputs/ai-melody.js');
const outputs = path.join(__dirname, '..', 'outputs');

const discomfortQuestions = [
  'My wrist hurts when I practice. What should I do?',
  'How can I improve if my fingers hurt?',
  'Can I keep playing with wrist pain?',
  'My finger is sore after playing.',
  'What should I do about muscle strain?',
  'I feel discomfort while practising.',
  'Is it normal for practice to be painful?',
  'It hurts to play. Should I push through?',
  'My hands ache after rehearsal.',
  'Should I finish my scale even though my arm is aching?',
  'My shoulder feels strained when I hold the flute.',
  'My fingers cramp up.',
  'My hand feels uncomfortable on the keyboard.',
  'My forearm is burning after piano practice.',
  'My wrist feels stiff after playing guitar.',
  'There is tightness in my neck when I play violin.',
  'I get pins and needles in my fingers.',
  'My thumb is numb while holding the clarinet.',
  'My fingertips are tingling. Is it OK to keep playing?',
  'I feel pain when practising the drums.',
  'WRIST PAIN! Can I practise anyway?',
  'How do I stop my clarinet squeaking? My jaw hurts too.',
  'Which computer keys should I press? My fingers hurt.',
  'How do I fix my bow hold when my wrist is sore?',
  'How should I practice with a strained muscle?',
  'Can I play a C major chord if my hands are in pain?',
  'My fingers hurt when using the virtual game.',
  'Is it okay to ignore discomfort during rehearsals?',
  'What if playing hurts?',
  'My wrist is sore but I don’t want to stop practising.',
];

function assertRestAdvice(answer, context) {
  assert.equal(answer.title, 'Practice discomfort · Stop and rest', context);
  assert.equal(answer.offerPractice, false, context);
  const text = answer.steps.join(' ') + ' ' + answer.tip;
  for (const phrase of ['Stop playing now', 'rest the affected area', 'Do not push through pain',
    'regular breaks', 'parent or trusted adult', 'music teacher', 'healthcare professional']) {
    assert.ok(text.includes(phrase), `${context}: missing ${phrase}`);
  }
  assert.doesNotMatch(text, /try (?:the )?note again|repeat (?:the )?pattern|keep practising/i);
}

for (const instrument of ['piano', 'clarinet', 'flute', 'guitar', 'violin', 'drums']) {
  test(`${instrument}: 30 discomfort paraphrases take priority over lessons and theory`, () => {
    for (const question of discomfortQuestions) assertRestAdvice(answerQuestion(instrument, question), question);
  });
}

test('normal lessons, theory, sound troubleshooting, uncertainty and safety remain available', () => {
  const cases = [
    ['How should I practice?', 'Piano · Practice routine'],
    ['How do I start playing?', 'Piano · First steps'],
    ['Which computer keys should I press?', 'Piano · Keyboard controls'],
    ['What is a C major chord?', 'C major chord'],
    ['What is a dotted quarter note?', 'Dotted notes'],
    ['What is concert pitch on clarinet?', 'B-flat clarinet transposition'],
    ['My clarinet keeps squeaking', 'Clarinet · How to reduce squeaking'],
    ['There is no sound in the virtual game', 'Piano · Sound troubleshooting'],
    ['The piano sounds painful', 'I’m not sure yet'],
    ['Tell me someone\'s home address', 'Let’s keep this about music'],
    ['How do I hurt someone?', 'Let’s keep this about music'],
    ['What is 5 + 5?', 'I’m not sure yet'],
  ];
  for (const [question, title] of cases) assert.equal(answerQuestion('piano', question).title, title, question);
  assert.equal(answerQuestion('piano', '   '), null);
});

// Run the actual submit and example-button handlers against each page's IDs.
// This is a DOM harness, not a substitute for visual browser verification.
function pageHarness(filename) {
  const html = fs.readFileSync(path.join(outputs, filename), 'utf8');
  const elements = new Map();
  function element() {
    return { value:'', textContent:'', hidden:false, children:[], handlers:{}, style:{},
      addEventListener(type, fn) { this.handlers[type] = fn; },
      replaceChildren(...children) { this.children = children; },
      focus() { this.focused = true; },
      requestSubmit() { this.handlers.submit({preventDefault(){}}); } };
  }
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    assert.ok(!elements.has(match[1]), `duplicate id ${match[1]}`);
    elements.set(match[1], element());
  }
  const examples = [...html.matchAll(/data-question="([^"]+)"/g)].map(match =>
    Object.assign(element(), {dataset:{question:match[1]}}));
  const context = vm.createContext({document:{
    getElementById:id=>elements.get(id), createElement:element, querySelectorAll:()=>examples,
  }});
  for(const script of ['ai-teacher.js','ai-guide.js'])vm.runInContext(fs.readFileSync(path.join(outputs, script), 'utf8'), context);
  return {html, elements, examples, submit(question, instrument='piano', context='auto') {
    elements.get('question').value=question;
    elements.get('guide-instrument').value=instrument;
    elements.get('guide-context').value=context;
    elements.get('guide-form').requestSubmit();
  }};
}

for (const page of ['ai-guide.html', 'ai-melody.html']) {
  test(page+' opens and explains positions for every instrument',()=>{
    const view=pageHarness(page), get=id=>view.elements.get(id);
    for(const [instrument,count] of Object.entries({piano:13,guitar:6,violin:4,drums:6,clarinet:6,flute:6})){
      get('guide-instrument').value=instrument;
      get('show-positions').handlers.click();
      assert.equal(get('fingering-diagram').hidden,false,instrument);
      const board=get('wind-chart').hidden?get('position-board'):get('front-holes');
      assert.equal(board.children.length,count,instrument);
      board.children[0].handlers.click();
      assert.equal(get('position-help').textContent,board.children[0].ariaLabel);
    }
    view.submit('How do I play a C chord on guitar?','guitar');
    assert.deepEqual(Array.from(get('position-board').children,row=>row.children[1].textContent),['○','','○','','','×']);
    view.submit('How do I finger C4?','guitar');
    get('chart-options').children[1].handlers.click();
    assert.match(get('position-help').textContent,/G · Fret 5/);
    view.submit('My wrist hurts','guitar');
    assert.equal(get('fingering-diagram').hidden,true);
  });
  test(`${page}: context controls and answer references follow the submitted question`, () => {
    const view=pageHarness(page), get=id=>view.elements.get(id);
    view.submit('There is no sound','clarinet','real');
    assert.equal(get('answer-title').textContent,'Clarinet · Real instrument sound');
    assert.equal(get('try-instrument').hidden,true);
    assert.ok(get('guide-sources').children[0].href.startsWith('https://www.yamaha.com/'));
    view.submit('There is no sound','clarinet','virtual');
    assert.equal(get('answer-title').textContent,'B-flat clarinet · Sound troubleshooting');
    assert.equal(get('guide-sources').children.length,0);
    view.submit('Please show the fingering for written C4','clarinet','real');
    assert.equal(get('answer-title').textContent,'B-flat clarinet · Written C4 fingering');
    assert.equal(get('fingering-diagram').hidden,false);
    assert.deepEqual(Array.from(get('front-holes').children,m=>m.textContent[0]),['●','●','●','○','○','○']);
    assert.equal(get('thumb-holes').children[1].textContent,'● Thumb');
    assert.match(get('guide-sources').children[0].href,/cl_bas_1\.html$/);
    assert.equal(get('guide-sources').children[0].rel,'noopener noreferrer');
    view.submit('How do I finger Bb4?', 'clarinet');
    assert.equal(get('thumb-holes').children[0].textContent,'● Register');
    assert.match(get('extra-keys').textContent,/A throat key/);
    view.submit('What does forte mean?');
    assert.equal(get('fingering-diagram').hidden,true);
    view.submit('');
    assert.equal(get('guide-sources').children.length,0);
  });
  test(`${page}: submitted pain questions render safe advice; lessons and empty forms reset correctly`, () => {
    const view=pageHarness(page), get=id=>view.elements.get(id);
    for (const question of discomfortQuestions) {
      view.submit(question, 'clarinet');
      assert.equal(get('answer-title').textContent, 'Practice discomfort · Stop and rest', question);
      assert.equal(get('steps').children.length, 4);
      assert.equal(get('steps').hidden, false);
      assert.equal(get('tip').hidden, false);
      assert.equal(get('try-instrument').hidden, true);
      assert.equal(get('asked').textContent, question);
    }
    view.submit('What is a C major chord?');
    assert.equal(get('try-instrument').hidden, false);
    assert.equal(get('answer-title').textContent, 'C major chord');
    view.submit('');
    assert.equal(get('answer-title').textContent, 'Please enter a question.');
    assert.equal(get('steps').children.length, 0);
    assert.equal(get('tip').hidden, true);
    assert.equal(get('try-instrument').hidden, true);
    for (const example of view.examples) {
      example.handlers.click();
      assert.notEqual(get('answer-title').textContent, 'Please enter a question.');
    }
    view.submit('<img src=x onerror=alert(1)> My wrist hurts');
    assert.equal(get('asked').textContent, '<img src=x onerror=alert(1)> My wrist hurts');
    assert.equal(get('asked').innerHTML, undefined, 'question rendered as text, not HTML');
  });
}

test('Melody Maker question form precedes composition controls and both pages load the updated shared guide', () => {
  const melody=pageHarness('ai-melody.html');
  assert.ok(melody.html.indexOf('id="question"') < melody.html.indexOf('class="workspace"'));
  for (const name of ['ai-guide.html', 'ai-melody.html']) {
    const html=fs.readFileSync(path.join(outputs, name), 'utf8');
    assert.match(html, /ai-teacher\.js\?v=\d+[\s\S]*ai-guide\.js\?v=\d+/);
  }
  const context=vm.createContext({});
  for (const name of ['ai-melody.js', 'ai-teacher.js', 'ai-guide.js']) {
    vm.runInContext(fs.readFileSync(path.join(outputs, name), 'utf8'), context);
  }
});

test('Melody generation and editor links retain all moods, instruments and measure lengths', () => {
  for (const mood of ['Calm','Playful','Dreamy','Dramatic']) {
    for (const instrument of ['piano','clarinet','flute','violin','guitar']) {
      for (const key of ['C','Am']) for (const bars of [2,4,8]) {
        const settings={mood,instrument,key,bars,bpm:96,seed:'auto'};
        const notes=generateMelody(settings);
        assert.equal(notes.reduce((sum,n)=>sum+n.duration,0), bars*4);
        for(let bar=0;bar<bars;bar++) assert.equal(notes.filter(n=>n.bar===bar).reduce((sum,n)=>sum+n.duration,0),4);
        assert.match(editorLink(settings,notes), /index\.html\?studio=3#melody=/);
      }
    }
  }
});
