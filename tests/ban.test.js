const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

/** The request function with a signed-in listener, answering each path with what `answers` gives it. */
function app(answers) {
  const seen = { ended: [], alerts: [], asked: [], links: [], opened: [] };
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
    const [status, code, details] = answers[path] ?? [200];
    return { ok: status < 300, status, json: async () => ({ error: { code, message: code, details } }), text: async () => '{}' };
  };
  const load = makeLoader({
    '@/store/authStore': { useAuthStore: { getState: () => auth } },
    '@/utils/alert': {
      Alert: {
        alert: (title, _message, buttons) => {
          seen.alerts.push(title);
          buttons?.[1]?.onPress?.();
        },
      },
    },
    '@/store/banStore': { useBanStore: { getState: () => ({ show: (url) => seen.links.push(url), clear() {} }) } },
    'expo-web-browser': { openBrowserAsync: async (url) => seen.opened.push(url) },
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

test('signing in to a banned account says so without signing anything out', async () => {
  const { http, seen } = app({ '/v1/auth/login': banned });
  await assert.rejects(http.apiRequest('/v1/auth/login', { method: 'POST', auth: false, body: {} }));
  assert.deepStrictEqual(seen.ended, []);
});

test('the link the server sends is kept and offered, and only a secure one', async () => {
  // The token is after the #, and has to arrive with it.
  const url = 'https://x.test/appeal#abc';
  const withLink = app({ '/v1/me': [403, 'account_banned', { appealUrl: url }] });
  await assert.rejects(withLink.http.apiRequest('/v1/me'));
  assert.deepStrictEqual(withLink.seen.links, [url]);
  assert.deepStrictEqual(withLink.seen.opened, [url]);

  const odd = app({ '/v1/auth/login': [403, 'account_banned', { appealUrl: 'javascript:alert(1)' }] });
  await assert.rejects(odd.http.apiRequest('/v1/auth/login', { method: 'POST', auth: false, body: {} }));
  assert.deepStrictEqual(odd.seen.links, [null]);
  // With no link of its own, the website.
  assert.deepStrictEqual(odd.seen.opened, ['https://x.test']);
});
