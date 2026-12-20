const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { discography, eachSongOnce, releaseSummary } = load('domain/discography');

const releases = [
  { id: 'a', type: 'album', releaseDate: '2024-03-01', trackCount: 12 },
  { id: 'b', type: 'single', releaseDate: '2026-07-09', trackCount: 1 },
  { id: 'c', type: 'ep', trackCount: 4 },
  { id: 'd', type: 'album', releaseDate: '2025-01-01', trackCount: 0 },
];
const ids = (list) => list.map((a) => a.id).join('');

test('releases go by date either way, undated ones last, and filter by kind', () => {
  assert.strictEqual(ids(discography(releases, 'all', 'newest')), 'bdac');
  assert.strictEqual(ids(discography(releases, 'all', 'oldest')), 'adbc');
  assert.strictEqual(ids(discography(releases, 'album', 'newest')), 'da');
  assert.strictEqual(ids(discography(releases, 'single', 'newest')), 'b');
});

test('a release says what it is, its year and how many songs', () => {
  assert.strictEqual(releaseSummary(releases[0]), 'Album · 2024 · 12 songs');
  assert.strictEqual(releaseSummary(releases[1]), 'Single · 2026 · 1 song');
  assert.strictEqual(releaseSummary(releases[2]), 'EP · 4 songs');
});

test('a song on two releases is heard once', () => {
  assert.deepStrictEqual(eachSongOnce([[{ id: '1' }, { id: '2' }], [{ id: '2' }, { id: '3' }]]).map((t) => t.id), ['1', '2', '3']);
});

test('related releases show one per artist, the closest first', () => {
  const { onePerArtist } = require('./load')()('domain/onePerArtist');
  const r = (id, artistId) => ({ id, artistId });
  assert.deepStrictEqual(onePerArtist([r(1, 'a'), r(2, 'b'), r(3, 'a'), r(4, 'c'), r(5, 'b')]).map((x) => x.id), [1, 2, 4]);
});
