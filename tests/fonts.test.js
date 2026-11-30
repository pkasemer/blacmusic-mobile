const test = require('node:test');
const assert = require('node:assert');
const makeLoader = require('./load');

const { withFontFile, nearestWeight } = makeLoader()('theme/fontWeights');

test('a weight picks the DM Sans file of that weight, and no weight leaves the style alone', () => {
  assert.deepStrictEqual(withFontFile({ fontFamily: 'DMSans-Regular', fontWeight: '700', fontSize: 15 }), { fontFamily: 'DMSans-Bold', fontSize: 15 });
  const plain = { fontFamily: 'DMSans-Medium' };
  assert.strictEqual(withFontFile(plain), plain);
  assert.deepStrictEqual([nearestWeight('bold'), nearestWeight('normal'), nearestWeight(200), nearestWeight('600'), nearestWeight('900')], ['700', '400', '400', '600', '800']);
});
