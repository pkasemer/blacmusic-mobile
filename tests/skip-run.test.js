const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { createSkipRun, swapUpcoming } = load('audio/music/skipRun');

test('three songs passed over in a row ask for a new mix, based on the last one stayed with', () => {
  const run = createSkipRun();
  assert.strictEqual(run.movedOn('a', true), null);
  assert.strictEqual(run.movedOn('b', false), null);
  assert.strictEqual(run.movedOn('c', false), null);
  assert.deepStrictEqual(run.movedOn('d', false), { stayedWith: 'a' });
  // The count starts again.
  assert.strictEqual(run.movedOn('e', false), null);
});

test('a song stayed with breaks the run, and another list forgets it', () => {
  const run = createSkipRun();
  run.movedOn('a', false);
  run.movedOn('b', false);
  run.movedOn('c', true);
  assert.strictEqual(run.movedOn('d', false), null);
  assert.strictEqual(run.movedOn('e', false), null);
  run.reset();
  run.movedOn('f', false);
  run.movedOn('g', false);
  assert.deepStrictEqual(run.movedOn('h', false), { stayedWith: null });
});

test("only the app's songs still to come are swapped", () => {
  const queue = ['played', 'now', 'mine', 'old1', 'old2'];
  assert.deepStrictEqual(swapUpcoming(queue, 1, (x) => x.startsWith('old') || x === 'played', ['new1', 'new2']), [
    'played',
    'now',
    'mine',
    'new1',
    'new2',
  ]);
});
