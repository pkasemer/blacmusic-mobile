const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

/** The request function with a signed-in listener, answering each path with what `answers` gives it. */
function app(answers) {
  const seen = { ended: [], alerts: [], asked: [] };
  const auth = {
    accessToken: 'a',
    accessExpiresAt: Date.now() + 60 * 60 * 1000,
    refreshToken: 'r',
    clear(why) {
      seen.ended.push(why);
      auth.refreshToken = null;
    },
    setSession() {},
  };
  global.fetch = async (url) => {
    const path = url.replace('https://x.test', '');
    seen.asked.push(path);
    const [status, code] = answers[path] ?? [200];
    return { ok: status < 300, status, json: async () => ({ error: { code, message: code } }), text: async () => '{}' };
  };
  const load = makeLoader({
    '@/store/authStore': { useAuthStore: { getState: () => auth } },
    '@/utils/alert': { Alert: { alert: (title) => seen.alerts.push(title) } },
    '@/api/blac/config': { API_URL: 'https://x.test', PLATFORM_HEADERS: {} },
  });
  return { http: load('api/blac/http'), auth, seen };
}

const banned = [403, 'account_banned'];

test('a banned account is signed out at the first refused call, downloads and all', async () => {
  const { http, seen } = app({ '/v1/me/library/artists': banned, '/v1/me': banned });
  await assert.rejects(http.apiRequest('/v1/me/library/artists'));
  assert.deepStrictEqual(seen.ended, ['user']);
  assert.deepStrictEqual(seen.alerts, ['Account suspended']);
});

test('on an older server a suspended artist alone stays signed in', async () => {
  const { http, seen } = app({ '/v1/me/releases': banned });
  await assert.rejects(http.apiRequest('/v1/me/releases'));
  assert.deepStrictEqual(seen.ended, []);
  assert.deepStrictEqual(seen.asked, ['/v1/me/releases', '/v1/me']);
});

test('calls refused together sign out once', async () => {
  const { http, seen } = app({ '/v1/a': banned, '/v1/b': banned, '/v1/me': banned });
  await Promise.allSettled([http.apiRequest('/v1/a'), http.apiRequest('/v1/b')]);
  assert.deepStrictEqual(seen.ended, ['user']);
});

test('a refused renewal that says banned signs out and says so', async () => {
  const { http, auth, seen } = app({ '/v1/auth/refresh': banned });
  auth.accessExpiresAt = 0;
  await http.apiRequest('/v1/a').catch(() => {});
  assert.deepStrictEqual(seen.ended, ['user']);
  assert.deepStrictEqual(seen.alerts, ['Account suspended']);
});

test('signing in to a banned account only reports it', async () => {
  const { http, seen } = app({ '/v1/auth/login': banned });
  await assert.rejects(http.apiRequest('/v1/auth/login', { method: 'POST', auth: false, body: {} }));
  assert.deepStrictEqual(seen.ended, []);
});
