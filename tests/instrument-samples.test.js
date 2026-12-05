const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'outputs', 'script.js'), 'utf8');
const start = source.indexOf('const pitchName=');
const end = source.indexOf('function flash(', start);
assert.ok(start >= 0 && end > start, 'audio source section found');

function audioParameter() {
  return {
    value: 0,
    setValueAtTime(value) { this.value = value; },
    linearRampToValueAtTime() {},
    setTargetAtTime() {},
  };
}

function audioNode() {
  return {
    connect() {},
    disconnect() {},
    start() {},
    stop() {},
    addEventListener() {},
  };
}

function audioHarness() {
  const elements = new Map();
  const document = {
    querySelector(id) {
      if (!elements.has(id)) elements.set(id, { dataset: {}, textContent: '' });
      return elements.get(id);
    },
  };
  const audio = {
    state: 'running',
    currentTime: 0,
    createGain: () => ({ ...audioNode(), gain: audioParameter() }),
    createPeriodicWave: () => ({}),
    createOscillator: () => ({ ...audioNode(), setPeriodicWave() {}, frequency: audioParameter() }),
    createBiquadFilter: () => ({ ...audioNode(), frequency: audioParameter(), Q: audioParameter(), gain: audioParameter() }),
    createBufferSource: () => ({ ...audioNode(), playbackRate: audioParameter() }),
  };
  return vm.runInNewContext(source.slice(start, end) + `
    ;({sampleAnchors, drumUrls, urlForNote, instrumentBuffers, playInstrumentNote, playBackingNote})
  `, {
    audio, audioContext: null, master: audioNode(), document, window: {setTimeout() {}},
    activeSources: new Set(), activeVoices: new Set(), instrumentVoices: new Map(),
    monophonicInstruments: new Set(['clarinet', 'flute']), rhythmState: null,
    rememberFeedbackVoice() {},
  });
}

test('the piano A0 URL points to the verified recording and missing guitar files are not loaded', () => {
  const app = audioHarness();
  assert.equal(app.urlForNote('piano', 21), 'https://tonejs.github.io/audio/salamander/A0.mp3');
  assert.ok(app.sampleAnchors.piano.includes(21));
  assert.equal(app.urlForNote('piano', 24), 'https://nbrosowsky.github.io/tonejs-instruments/samples/piano/C1.mp3');
  assert.equal(Math.max(...app.sampleAnchors.guitar), 74);
  assert.equal(Object.keys(app.drumUrls).length, 10);
});

test('A0 plays its own sample at normal speed and a nearby sample at the exact pitch ratio', () => {
  const app = audioHarness();
  const lowA = { duration: 1 }, lowC = { duration: 1 };
  const piano = new Map([[21, lowA], [24, lowC]]);
  app.instrumentBuffers.piano = piano;
  const exact = app.playInstrumentNote('piano', 21, .24, '', false).source;
  assert.equal(exact.buffer, lowA);
  assert.equal(exact.playbackRate.value, 1);
  piano.delete(21);
  const nearby = app.playInstrumentNote('piano', 21, .24, '', false).source;
  assert.equal(nearby.buffer, lowC);
  assert.equal(nearby.playbackRate.value, 2 ** (-3 / 12));
});

test('high guitar notes and backing notes use the correct pitch when no nearby recording is loaded', () => {
  const app = audioHarness();
  const d5 = { duration: 1 };
  app.instrumentBuffers.guitar = new Map([[74, d5]]);
  const close = app.playInstrumentNote('guitar', 76, .24, '', false).source;
  assert.equal(close.buffer, d5);
  assert.equal(close.playbackRate.value, 2 ** (2 / 12));
  const e6 = app.playInstrumentNote('guitar', 88, .24, '', false).source;
  assert.equal(e6.frequency.value, 440 * 2 ** ((88 - 69) / 12));
  const backing = app.playBackingNote('guitar', 48, .5).source;
  assert.equal(backing.frequency.value, 440 * 2 ** ((48 - 69) / 12));
});
