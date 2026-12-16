/**
 * The iPhone side of notification pictures. Expo's push service marks a message with a picture as mutable and puts the
 * picture's link in the payload; this small extension (Swift, it cannot be written in JS) downloads the picture and
 * attaches it before iOS shows the notification. Android needs nothing: it shows the picture by itself.
 *
 * The extension is built into the app by @bacons/apple-targets when the native iOS project is generated
 * (`expo prebuild` or an EAS build), so it takes a new app build, not just an over-the-air update.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'notification-service',
  // The extension is its own process with its own bundle id, built from the app's. iOS 15 and later get pictures.
  deploymentTarget: '15.1',
});
