const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { questions, matches } = require('../outputs/instrument-quiz');

test('all 80 paths give one or two playable choices and each instrument can win alone', () => {
  const winners = new Set();
  const html = fs.readFileSync(require.resolve('../outputs/index.html'), 'utf8');
  let paths = 0;
  for (const sound of questions[0].options) {
    for (const motion of questions[1].options) {
      for (const role of questions[2].options) {
        const results = matches([sound, motion, role].map(option => option.slice(1)));
        assert.ok(results.length >= 1 && results.length <= 2);
        for (const id of results) assert.ok(html.includes('data-instrument="' + id + '"'));
        if (results.length === 1) winners.add(results[0]);
        paths++;
      }
    }
  }
  assert.equal(paths, 80);
  assert.deepEqual([...winners].sort(), ['clarinet','drums','flute','guitar','piano','violin']);
});

test('quiz accepts revised answers, resets, and activates the matching Free Play card', () => {
  const elements = new Map();
  function element() {
    return {
      children: [], focus() {}, showModal() { this.open = true; }, close() { this.open = false; },
      replaceChildren() { this.children = []; }, append(child) { this.children.push(child); },
      addEventListener(type, handler) { this[type] = handler; }
    };
  }
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  let selection;
  const document = {
    getElementById, createElement: element,
    querySelector(selector) {
      const id = selector.match(/data-instrument="(\w+)"/)[1];
      return { querySelector: () => ({textContent:id}), click() { selection = id; } };
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../outputs/instrument-quiz'), 'utf8'), {document});
  const pick = index => getElementById('quiz-options').children[index].click();
  getElementById('quiz-open').click();
  pick(0);
  getElementById('quiz-back').click();
  pick(1);
  pick(1);
  pick(0);
  assert.match(getElementById('quiz-options').children[0].textContent, /guitar/);
  pick(1);
  assert.equal(getElementById('quiz-progress').textContent, 'Question 1 of 3');
  pick(3);
  pick(4);
  pick(2);
  pick(0);
  assert.equal(selection, 'flute');
  assert.equal(getElementById('instrument-quiz').open, false);
});
