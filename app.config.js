/**
 * Two installable variants of the same app, so both can live on one phone:
 *
 *   production  → "Blac"      com.blac.music       link scheme blac://
 *   development → "Blac Dev"  com.blac.music.dev   link scheme blac-dev://
 *
 * The variant comes from the APP_VARIANT environment variable, which the EAS build profiles set
 * (see eas.json). Everything not listed here is taken from app.json.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';

// Shared links (see src/utils/share.ts) open straight in the production app. The website must vouch for it with
// /.well-known/apple-app-site-association and /.well-known/assetlinks.json. Only these pages: sign-in answers and the
// legal pages on the same site stay in the browser.
const SITE = 'blacmusic.pkasemer.com';
const SHARED_PATHS = ['/track/', '/album/', '/artist/', '/playlist/', '/podcast/'];

module.exports = ({ config }) => ({
  ...config,
  name: IS_DEV ? 'Blac Dev' : config.name,
  // Google sign-in and YouTube connect answer on blacmusic://, which both variants must open.
  scheme: IS_DEV ? ['blac-dev', 'blacmusic'] : config.scheme,
  ios: {
    ...config.ios,
    bundleIdentifier: IS_DEV ? 'com.blac.music.dev' : config.ios.bundleIdentifier,
    // The notification picture extension (targets/notification-service) is signed with this team. Set APPLE_TEAM_ID in the
    // build's environment, or ios.appleTeamId in app.json; without it the plugin warns and the iOS build may fail.
    appleTeamId: process.env.APPLE_TEAM_ID || config.ios.appleTeamId,
    ...(IS_DEV ? null : { associatedDomains: [`applinks:${SITE}`] }),
  },
  android: {
    ...config.android,
    package: IS_DEV ? 'com.blac.music.dev' : config.android.package,
    ...(IS_DEV
      ? null
      : {
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              data: SHARED_PATHS.map((pathPrefix) => ({ scheme: 'https', host: SITE, pathPrefix })),
              category: ['BROWSABLE', 'DEFAULT'],
            },
          ],
        }),
  },
});
