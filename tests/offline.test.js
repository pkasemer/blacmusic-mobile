const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

const load = makeLoader();
const { offlineItems, groupByArtist, groupByRelease, searchDownloads } = load('domain/offline');
const { createReachWatch } = load('network/reach');

const song = (id, over = {}) => ({ kind: 'track', id, title: `Song ${id}`, artistId: 'a1', artistName: 'Kato', albumTitle: null, releaseId: null, ...over });
const saved = (item, addedAt, over = {}) => ({ id: item.id, item, state: 'done', localUri: `file:///${item.id}`, expiresAt: null, addedAt, ...over });

test('only finished downloads that have not run out can be played offline, newest first', () => {
  const downloads = {
    a: saved(song('a'), 1),
    b: saved(song('b'), 3),
    c: saved(song('c'), 2, { state: 'downloading' }),
    d: saved(song('d'), 4, { expiresAt: 99 }),
    e: saved(song('e'), 5, { localUri: null }),
  };
  assert.deepStrictEqual(offlineItems(downloads, 100).map((i) => i.id), ['b', 'a']);
});

const episode = { kind: 'episode', id: 'e1', title: 'Talk one', podcastId: 'p1', podcastTitle: 'Kampala Talk' };
// Newest first, as the app keeps them.
const items = [
  episode,
  song('2', { releaseId: 'r1', albumTitle: 'Nights' }),
  song('1', { releaseId: 'r1', albumTitle: 'Nights' }),
  song('3', { artistId: 'a2', artistName: 'Ava', title: 'Beyoncé Dance', featuredArtists: [{ id: null, name: 'Ben' }] }),
];

test('downloads group by artist, A to Z', () => {
  assert.deepStrictEqual(groupByArtist(items).map((g) => [g.title, g.detail]), [
    ['Ava', '1 song'],
    ['Kampala Talk', '1 episode'],
    ['Kato', '2 songs'],
  ]);
});

test('downloads group by release, in the order the songs were saved; a loose song stands alone', () => {
  assert.deepStrictEqual(groupByRelease(items).map((g) => [g.title, g.detail, g.items.map((i) => i.id)]), [
    ['Beyoncé Dance', 'Ava · 1 song', ['3']],
    ['Kampala Talk', '1 episode', ['e1']],
    ['Nights', 'Kato · 2 songs', ['1', '2']],
  ]);
});

test('offline search looks at titles, every artist, releases and podcasts', () => {
  const ids = (q) => searchDownloads(items, q).map((i) => i.id);
  assert.deepStrictEqual(ids('beyonce'), ['3']);
  assert.deepStrictEqual(ids('BEN dance'), ['3']);
  assert.deepStrictEqual(ids('nights kato'), ['2', '1']);
  assert.deepStrictEqual(ids('kampala'), ['e1']);
  assert.deepStrictEqual(ids('nothing like it'), []);
  assert.strictEqual(searchDownloads(items, '  ').length, 4);
});

test('one lost request does not put the app offline; two unanswered checks do, and one answer brings it back', async () => {
  let answers = [false, true];
  const changes = [];
  const watch = createReachWatch({ probe: async () => answers.shift() ?? false, onChange: (r) => changes.push(r), wait: async () => {}, every: 1_000_000 });
  await watch.suspect();
  assert.deepStrictEqual(changes, []);
  answers = [false, false];
  await watch.suspect();
  assert.deepStrictEqual(changes, [false]);
  answers = [false];
  await watch.suspect(); // Already known: not asked again.
  assert.strictEqual(answers.length, 1);
  await watch.check();
  answers = [true];
  await watch.check();
  assert.deepStrictEqual(changes, [false, true]);
  watch.stop();
});

test('a download is found by its file name after an update moves the app folder', () => {
  const { fileNameOf } = load('offline/downloadPaths');
  assert.strictEqual(fileNameOf('file:///var/mobile/Containers/Data/Application/OLD-UUID/Documents/blac-downloads/trk_1.mp3'), 'trk_1.mp3');
  assert.strictEqual(fileNameOf('file:///data/user/0/app/files/blac-downloads/a%20b.m4a'), 'a b.m4a');
});
