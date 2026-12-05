const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { followConnection, followStall, readyToRetry } = load('audio/music/stallRules');

const report = (more) => ({ playing: false, buffering: false, error: false, loaded: 10, ...more });

test('waiting for audio is retried only when nothing more arrives for a long while', () => {
  let stall = followStall(null, report({ buffering: true }), true, 0);
  assert.strictEqual(readyToRetry(stall, false, 19000), false);
  // Slow but arriving.
  stall = followStall(stall, report({ buffering: true, loaded: 14 }), true, 15000);
  assert.strictEqual(readyToRetry(stall, false, 25000), false);
  assert.strictEqual(readyToRetry(stall, false, 36000), true);
});

test('when the connection comes back, or changes, it tries again straight away', () => {
  let stall = followStall(null, report({ buffering: true }), true, 0);
  stall = followConnection(stall, true, false, 1000);
  assert.strictEqual(readyToRetry(stall, true, 60000), false);
  stall = followConnection(stall, false, false, 61000);
  assert.strictEqual(readyToRetry(stall, false, 61500), false);
  assert.strictEqual(readyToRetry(stall, false, 63000), true);
  const moved = followConnection(followStall(null, report({ buffering: true }), true, 0), false, true, 100);
  assert.strictEqual(readyToRetry(moved, false, 2000), true);
});

test('a pause ends the wait; an error keeps it until music plays', () => {
  const waiting = followStall(null, report({ buffering: true }), true, 0);
  assert.strictEqual(followStall(waiting, report({}), true, 100), null);
  assert.strictEqual(followStall(waiting, report({ buffering: true }), false, 100), null);
  const broken = followStall(null, report({ error: true }), true, 0);
  const still = followStall(broken, report({}), true, 1000);
  assert.strictEqual(still.kind, 'error');
  assert.strictEqual(readyToRetry(still, false, 4000), true);
  assert.strictEqual(followStall(still, report({ playing: true }), true, 5000), null);
});
