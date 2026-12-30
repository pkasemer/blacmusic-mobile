const test = require('node:test');
const assert = require('node:assert');
const { volumeForGain } = require('./load')()('audio/music/loudness');

test('a song with a negative gain plays quieter, by the decibels given', () => {
  assert.ok(Math.abs(volumeForGain(-6, true) - 0.501) < 0.001);
  assert.ok(Math.abs(volumeForGain(-20, true) - 0.1) < 0.001);
  assert.strictEqual(volumeForGain(0, true), 1);
});

test('a song that is too quiet stays at full volume, since the player cannot go higher', () => {
  assert.strictEqual(volumeForGain(4, true), 1);
});

test('nothing changes when the song has no gain or the setting is off', () => {
  assert.strictEqual(volumeForGain(null, true), 1);
  assert.strictEqual(volumeForGain(undefined, true), 1);
  assert.strictEqual(volumeForGain(Number.NaN, true), 1);
  assert.strictEqual(volumeForGain(-8, false), 1);
});
