const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { newLikes, seenAfter } = load('offline/likesRulesForDownload');
const { autoplayDue } = load('audio/music/queue');

test('only likes not dealt with yet are new', () => {
  assert.deepStrictEqual(newLikes(['c', 'b', 'a'], ['a', 'b']), ['c']);
});

test('what could not be looked up is tried later, and what was unliked is forgotten', () => {
  assert.deepStrictEqual(seenAfter(['d', 'c', 'a'], ['a', 'b'], ['c']), ['c', 'a']);
  // Liked again later, it is new again.
  assert.deepStrictEqual(newLikes(['b', 'c', 'a'], ['c', 'a']), ['b']);
});

test('autoplay looks for more only well into the last song, or when it has finished', () => {
  assert.strictEqual(autoplayDue(0, 200, false), false);
  assert.strictEqual(autoplayDue(59, 200, false), false);
  assert.strictEqual(autoplayDue(60, 200, false), true);
  assert.strictEqual(autoplayDue(0, 0, false), false);
  assert.strictEqual(autoplayDue(0, 200, true), true);
});
