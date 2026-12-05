const assert = require('node:assert/strict');
const test = require('node:test');
const { expandRepeatMeasures, playbackBeatForWrittenBeat } = require('../outputs/sheet-expression');

const note = (id, beat, durationBeats = 1, extra = {}) => ({ id, beat, durationBeats, ...extra });

test('starting from a written note or measure chooses its first performance occurrence', () => {
  const performance = expandRepeatMeasures([
    note('repeat-start', 0, 1, { repeatStart: true }),
    note('repeat-note', 5.5),
    note('repeat-end', 7, 1, { repeatEnd: true }),
    note('following-rest', 9, 1, { rest: true }),
  ], 4);

  assert.deepEqual(performance.measureOrder, [0, 1, 0, 1, 2]);
  assert.equal(playbackBeatForWrittenBeat(performance, 4, 4), 4);
  assert.equal(playbackBeatForWrittenBeat(performance, 5.5, 4), 5.5);
  assert.equal(playbackBeatForWrittenBeat(performance, 8, 4), 16);
  assert.equal(playbackBeatForWrittenBeat(performance, 9, 4), 17);
  assert.equal(playbackBeatForWrittenBeat(performance, 10, 4), null);
});

test('an empty measure and the tail of a long held note can both be starting points', () => {
  const gapped = expandRepeatMeasures([note('first', 0), note('last', 9)], 4);
  assert.equal(playbackBeatForWrittenBeat(gapped, 4, 4), 4);

  const held = expandRepeatMeasures([note('held', 0, 10)], 4);
  assert.deepEqual(held.measureOrder, [0]);
  assert.equal(playbackBeatForWrittenBeat(held, 8, 4), 8);
  assert.equal(playbackBeatForWrittenBeat(held, 12, 4), null);
});

test('invalid starts never fall back to the beginning of the score', () => {
  const performance = expandRepeatMeasures([note('first', 0)], 4);
  for (const invalid of [null, NaN, -1, Infinity, 2]) {
    assert.equal(playbackBeatForWrittenBeat(performance, invalid, 4), null);
  }
  assert.equal(playbackBeatForWrittenBeat(expandRepeatMeasures([], 4), 0, 4), null);
});
