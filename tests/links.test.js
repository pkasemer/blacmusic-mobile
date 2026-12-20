const test = require('node:test');
const assert = require('node:assert');
const { redirectSystemPath } = require('./load')()('app/+native-intent');

const to = (path) => redirectSystemPath({ path, initial: true });

test('a shared link opens in the Home tab, however it arrives', () => {
  assert.strictEqual(to('https://blacmusic.pkasemer.com/track/trk_1'), '/(home)/track/trk_1');
  assert.strictEqual(to('https://blacmusic.pkasemer.com/album/alb_1?x=1'), '/(home)/album/alb_1');
  assert.strictEqual(to('blacmusic://artist/art_1'), '/(home)/artist/art_1');
  assert.strictEqual(to('/playlist/pl_1/'), '/(home)/playlist/pl_1');
});

test('other links are left alone', () => {
  assert.strictEqual(to('blacmusic://auth/google?code=1'), '/');
  assert.strictEqual(to('/settings'), '/settings');
  assert.strictEqual(to('https://blacmusic.pkasemer.com/privacy'), 'https://blacmusic.pkasemer.com/privacy');
});
