const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { createSongCounter, inTurn, isDue, placeAfter, readSweeperConfig, secondsToCount, SWEEPER_OFF } = load('audio/music/sweeperRules');

/** Plays `key` from `from` to `to` seconds, reporting every half second. Returns how many times it was counted. */
function play(counter, key, from, to, durationSec, clock) {
  let counted = 0;
  for (let at = from; at <= to; at += 0.5) {
    clock.now += 500;
    if (counter.tick(key, true, at, durationSec, clock.now)) counted++;
  }
  return counted;
}

test('the settings are read, and anything odd means no sweeper', () => {
  const sweeper = { id: 'a1', url: 'https://x.test/a1.mp3', durationMs: 7027, loudnessLufs: -19 };
  const read = { id: 'a1', url: sweeper.url, durationMs: 7027 };
  // A server without the list names its one sweeper.
  assert.deepStrictEqual(readSweeperConfig({ everySongs: 5, sweeper }), { everySongs: 5, sweepers: [read] });
  const second = { id: 'b2', url: 'https://x.test/b2.mp3', durationMs: 3000 };
  assert.deepStrictEqual(readSweeperConfig({ everySongs: 3, sweepers: [sweeper, { id: 'bad' }, second], sweeper }), {
    everySongs: 3,
    sweepers: [read, second],
  });
  const odds = [null, {}, { everySongs: 0, sweepers: [], sweeper: null }, { everySongs: 5, sweeper: null }, { everySongs: 5, sweeper: { id: 'a' } }, { everySongs: 5, sweepers: [], sweeper }];
  for (const odd of odds) {
    assert.deepStrictEqual(readSweeperConfig(odd), SWEEPER_OFF);
  }
});

test('the sweepers take turns, also when the list changes', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const order = (lastId) => inTurn(list, lastId).map((x) => x.id).join('');
  assert.deepStrictEqual([order(null), order('a'), order('b'), order('c'), order('gone')], ['abc', 'bca', 'cab', 'abc', 'abc']);
});

test('a sweeper is due after enough songs, never when switched off', () => {
  assert.strictEqual(isDue(4, 5), false);
  assert.strictEqual(isDue(5, 5), true);
  assert.strictEqual(isDue(5, 0), false);
});

test('a song counts once it has played as long as a play needs', () => {
  assert.deepStrictEqual([secondsToCount(200), secondsToCount(40), secondsToCount(12)], [30, 20, 10]);
  const counter = createSongCounter();
  const song = {};
  const clock = { now: 0 };
  assert.strictEqual(play(counter, song, 0, 29, 200, clock), 0);
  assert.strictEqual(play(counter, song, 29.5, 90, 200, clock), 1);
  assert.strictEqual(counter.hasCounted(song), true);
});

test('skipped early or paused, it does not count; played to the end, it does', () => {
  const counter = createSongCounter();
  const clock = { now: 0 };
  const song = {};
  play(counter, song, 0, 10, 200, clock);
  // A long pause adds nothing.
  counter.tick(song, false, 10, 200, (clock.now += 500));
  assert.strictEqual(counter.tick(song, false, 10, 200, (clock.now += 600000)), false);
  assert.strictEqual(counter.tick(song, true, 10, 200, (clock.now += 500)), false);
  assert.strictEqual(counter.left(), false);
  // Sought to near the end, then the player moves on.
  play(counter, song, 198, 199, 200, clock);
  assert.strictEqual(counter.left(), true);
});

test('a song that runs out counts once, and a song on repeat counts each time round', () => {
  const counter = createSongCounter();
  const clock = { now: 0 };
  const song = {};
  assert.strictEqual(play(counter, song, 0, 8, 8, clock), 0);
  assert.strictEqual(counter.finished(), true);
  assert.strictEqual(counter.finished(), false);
  assert.strictEqual(play(counter, song, 0, 8, 8, clock), 0);
  assert.strictEqual(counter.finished(), true);
});

test('the place that follows depends on repeat', () => {
  assert.strictEqual(placeAfter(0, 3, 'off'), 1);
  assert.strictEqual(placeAfter(2, 3, 'off'), null);
  assert.strictEqual(placeAfter(2, 3, 'all'), 0);
  assert.strictEqual(placeAfter(1, 3, 'one'), 1);
});

test('a sweeper keeps the gain the server gives it, and only a number counts', () => {
  const body = (gainDb) => ({ everySongs: 3, sweepers: [{ id: 'a1', url: 'https://x.test/a1.mp3', durationMs: 7000, gainDb }] });
  assert.strictEqual(readSweeperConfig(body(-1.5)).sweepers[0].gainDb, -1.5);
  assert.strictEqual('gainDb' in readSweeperConfig(body('loud')).sweepers[0], false);
  assert.strictEqual('gainDb' in readSweeperConfig(body(undefined)).sweepers[0], false);
});
