const test = require('node:test');
const assert = require('node:assert');
const load = require('./load')();

const { latestReleases, mixSeeds, scatter, seedTracks, yourArtists } = load('domain/forYou');

const taste = (more) => ({ completed: 0, skipped: 0, replays: 0, liked: false, at: 0, ...more });
const none = () => false;

test('mixes start from songs lately finished or liked, never skipped or excluded ones', () => {
  const tastes = {
    trk_old: taste({ completed: 1, at: 1 }),
    trk_new: taste({ completed: 1, at: 5 }),
    trk_liked: taste({ liked: true, at: 3 }),
    trk_skipped: taste({ skipped: 3, at: 9 }),
    trk_out: taste({ completed: 4, at: 8 }),
  };
  const seeds = mixSeeds(tastes, ['trk_last', 'trk_new', 'epi_x', 'trk_first'], (id) => id === 'trk_out');
  assert.deepStrictEqual(seeds.map((s) => s.trackId), ['trk_new', 'trk_liked', 'trk_old', 'trk_last', 'trk_first']);
  assert.deepStrictEqual(seeds.map((s) => s.liked), [false, true, false, true, true]);
});

test('the two mixes are from different artists', () => {
  const seeds = ['a', 'gone', 'b', 'c', 'd'].map((trackId) => ({ trackId, liked: false }));
  const tracks = [{ id: 'a', artistId: '1' }, { id: 'b', artistId: '1' }, { id: 'c', artistId: '2' }, { id: 'd', artistId: '3' }];
  assert.deepStrictEqual(seedTracks(seeds, tracks).map((s) => s.track.id), ['a', 'c']);
});

test('your artists are ranked by listening and following, once there are enough', () => {
  const tastes = {
    t1: taste({ artistId: 'loved', completed: 3, liked: true }),
    t2: taste({ artistId: 'played', completed: 1 }),
    t3: taste({ artistId: 'skipped', skipped: 4 }),
    t4: taste({ artistId: 'left-out', completed: 20 }),
  };
  const excluded = (id) => id === 't4';
  assert.deepStrictEqual(yourArtists(tastes, ['followed'], excluded), ['loved', 'followed', 'played']);
  // Too few, or nothing really listened to: no row.
  assert.deepStrictEqual(yourArtists(tastes, [], excluded), []);
  assert.deepStrictEqual(yourArtists({}, ['a', 'b', 'c', 'd'], none), []);
});

test('the personal sections are spread among the others, never side by side', () => {
  const own = ['A', 'B', 'C'];
  const others = ['1', '2', '3', '4', '5'];
  const orders = new Set();
  for (let seed = 0.01; seed < 1; seed += 0.037) {
    const page = scatter(own, others, seed);
    assert.deepStrictEqual(page.filter((x) => others.includes(x)), others);
    assert.deepStrictEqual(page.filter((x) => own.includes(x)).sort(), own);
    page.forEach((x, i) => assert.ok(!(own.includes(x) && own.includes(page[i + 1]))));
    assert.deepStrictEqual(scatter(own, others, seed), page);
    orders.add(page.join(''));
  }
  assert.ok(orders.size > 5);
  // With nothing to part them, all are still shown.
  assert.deepStrictEqual(scatter(own, [], 0.4).sort(), own);
});

test('the latest from each artist, newest first, without what is shown already', () => {
  const album = (id, releaseDate) => ({ id, releaseDate });
  const lists = [[album('a1', '2026-01-01'), album('a2', '2026-05-01')], [album('b1', '2026-08-01')], [album('c1', '2026-09-01')], []];
  assert.deepStrictEqual(latestReleases(lists, new Set(['c1'])).map((a) => a.id), ['b1', 'a2']);
});
