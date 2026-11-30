const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

const rules = makeLoader()('auth/sessionRules');

test('only a clear refusal ends a session', () => {
  assert.strictEqual(rules.endForRefusal(401, 'invalid_token'), 'rejected');
  assert.strictEqual(rules.endForRefusal(403, 'account_banned'), 'user');
  for (const status of [400, 403, 404, 408, 429, 500, 502, 503]) assert.strictEqual(rules.endForRefusal(status, 'error'), null, String(status));
});

test('downloads kept for an account are removed only when someone else signs in', () => {
  assert.strictEqual(rules.mustRemoveKept('me', 'me'), false);
  assert.strictEqual(rules.mustRemoveKept('me', 'someone'), true);
  assert.strictEqual(rules.mustRemoveKept(null, 'someone'), false);
});

test("Google's and YouTube's answers are not opened as screens; other links are", () => {
  const { redirectSystemPath } = makeLoader()('app/+native-intent');
  assert.strictEqual(redirectSystemPath({ path: 'blacmusic://auth/google?status=ok&code=x', initial: false }), null);
  assert.strictEqual(redirectSystemPath({ path: 'blacmusic://youtube/connected?status=ok', initial: true }), '/');
  for (const path of ['blac://album/alb_1', '/auth/google-news', 'blacmusic://auth/googleplus']) {
    assert.strictEqual(redirectSystemPath({ path, initial: false }), path);
  }
});
