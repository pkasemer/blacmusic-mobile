const test = require('node:test');
const assert = require('node:assert');
const { crossfadeLength, fadeLevels } = require('./load')()('audio/music/crossfade');

test('the length is what was picked, held back for short songs and for little time left', () => {
  assert.strictEqual(crossfadeLength(6, 20, 200, 200), 6);
  assert.strictEqual(crossfadeLength(12, 20, 30, 200), 10);
  assert.strictEqual(crossfadeLength(12, 20, 200, 24), 8);
  assert.strictEqual(crossfadeLength(8, 5, 200, 200), 4.5);
});

test('off, or too little to fade, means no crossfade', () => {
  assert.strictEqual(crossfadeLength(0, 20, 200, 200), 0);
  assert.strictEqual(crossfadeLength(6, 1.2, 200, 200), 0);
  assert.strictEqual(crossfadeLength(6, 20, 0, 0), 6);
});

test('one song goes out as the other comes in, with the same power all through', () => {
  assert.deepStrictEqual(fadeLevels(0), { out: 1, in: 0 });
  const end = fadeLevels(1);
  assert.ok(Math.abs(end.out) < 1e-9 && end.in === 1);
  const mid = fadeLevels(0.5);
  assert.ok(Math.abs(mid.out ** 2 + mid.in ** 2 - 1) < 1e-9);
});
