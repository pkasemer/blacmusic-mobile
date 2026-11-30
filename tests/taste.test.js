const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

const rules = makeLoader()('taste/exclusionRules');

test('a choice is remembered until the server has it, and a change of mind on the way is not lost', () => {
  const choices = { a: { excluded: true, synced: false }, b: { excluded: false, synced: false } };
  assert.deepStrictEqual(rules.received(choices, 'a', true).a, { excluded: true, synced: true });
  assert.strictEqual(rules.received(choices, 'b', false).b, undefined);
  assert.strictEqual(rules.received(choices, 'a', false), choices);
});

test("the server's list is taken, with what it has not had yet on top", () => {
  const local = { a: { excluded: false, synced: false }, old: { excluded: true, synced: true }, new: { excluded: true, synced: false } };
  const next = rules.merged(local, ['a', 'elsewhere']);
  assert.deepStrictEqual(Object.entries(next).filter(([, c]) => c.excluded).map(([id]) => id).sort(), ['elsewhere', 'new']);
  assert.strictEqual(next.old, undefined);
});

/** The syncing, against a stand-in server. */
function setup(server) {
  class ApiError extends Error {
    constructor(status) {
      super('x');
      this.status = status;
    }
  }
  const byUser = {};
  const listening = {
    pending: [{ id: '1', trackId: 'trk_1' }, { id: '2', trackId: 'trk_2' }],
    tastes: { trk_1: {} },
    draft: { id: '3', trackId: 'trk_1' },
    sent: (ids) => (listening.pending = listening.pending.filter((e) => !ids.includes(e.id))),
    setDraft: (d) => (listening.draft = d),
  };
  const taste = makeLoader({
    react: {},
    'react-native': {},
    '@/api/blac/http': { ApiError, apiRequest: async (url, options) => server(url, options?.method ?? 'GET', ApiError) },
    '@/store/authStore': { useAuthStore: { getState: () => ({ user: { id: 'me' } }) } },
    '@/store/listeningStore': { useListeningStore: { getState: () => listening, setState: (f) => Object.assign(listening, f(listening)) } },
    '@/store/tasteStore': { useTasteStore: { getState: () => ({ change: (id, change) => (byUser[id] = change(byUser[id] ?? {})) , byUser }) } },
  })('taste/exclusions');
  return { taste, byUser, listening };
}

test('excluding drops what was waiting about the song, and is kept while the server cannot take it', async () => {
  let ready = false;
  const calls = [];
  const t = setup((url, method, ApiError) => {
    if (!ready) throw new ApiError(404);
    calls.push(`${method} ${url}`);
    return method === 'GET' ? { trackIds: ['trk_1'] } : undefined;
  });
  t.taste.setExcluded('trk_1', true);
  await t.taste.syncExclusions();
  assert.deepStrictEqual([t.listening.pending.map((e) => e.id), t.listening.draft, t.listening.tastes], [['2'], null, {}]);
  assert.deepStrictEqual(t.byUser.me, { trk_1: { excluded: true, synced: false } });
  ready = true;
  await t.taste.syncExclusions();
  assert.deepStrictEqual(calls, ['PUT /v1/me/taste-exclusions/trk_1', 'GET /v1/me/taste-exclusions']);
  assert.deepStrictEqual(t.byUser.me, { trk_1: { excluded: true, synced: true } });
});
