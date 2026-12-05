const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

/** The server settings as the app would work them out. */
function configWith({ dev, url, code }) {
  const before = { ...process.env };
  global.__DEV__ = dev;
  delete process.env.EXPO_PUBLIC_BLAC_API_URL;
  delete process.env.EXPO_PUBLIC_REQUIRE_EMAIL_CODE;
  if (url !== undefined) process.env.EXPO_PUBLIC_BLAC_API_URL = url;
  if (code !== undefined) process.env.EXPO_PUBLIC_REQUIRE_EMAIL_CODE = code;
  const config = makeLoader({ 'react-native': { Platform: { OS: 'ios' } }, 'expo-constants': { expoConfig: { hostUri: '192.168.0.2:8081' } } })('api/blac/config');
  process.env = before;
  delete global.__DEV__;
  return [config.API_URL, config.REQUIRE_EMAIL_CODE];
}

test('a release build or update with no settings uses the live server and asks for the email code', () => {
  assert.deepStrictEqual(configWith({ dev: false }), ['https://blacmusic.pkasemer.com', true]);
});

test('development without settings uses this computer, and settings are obeyed', () => {
  assert.deepStrictEqual(configWith({ dev: true }), ['http://192.168.0.2:8080', true]);
  assert.deepStrictEqual(configWith({ dev: true, url: 'https://x.test/' }), ['https://x.test', false]);
  assert.deepStrictEqual(configWith({ dev: false, url: 'https://x.test', code: 'false' }), ['https://x.test', false]);
  assert.deepStrictEqual(configWith({ dev: false, url: 'mock' }), [null, false]);
});

test('requests say whether the phone is an iPhone or Android, and nothing else', () => {
  const headersOn = (OS) => {
    global.__DEV__ = false;
    const config = makeLoader({ 'react-native': { Platform: { OS } }, 'expo-constants': { expoConfig: {} } })('api/blac/config');
    delete global.__DEV__;
    return config.PLATFORM_HEADERS;
  };
  assert.deepStrictEqual(headersOn('ios'), { 'X-Blac-Platform': 'ios' });
  assert.deepStrictEqual(headersOn('android'), { 'X-Blac-Platform': 'android' });
  assert.deepStrictEqual(headersOn('web'), {});
});
