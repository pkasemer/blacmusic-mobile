/**
 * Google sign-in and YouTube connect come back to the app as `blacmusic://…` links. They are answers, not pages: the
 * screen that opened the browser reads them, so Expo Router must not try to open them as a screen.
 */
const ANSWER = /^blacmusic:\/\/(auth\/google|youtube\/connected)(?=[/?#]|$)/i;

/** A shared link to a page, as the website's address, the app's own scheme or a bare path. */
const SHARED = /^(?:https?:\/\/[^/]+\/|[a-z][a-z0-9+.-]*:\/\/\/?|\/)?(track|album|artist|playlist|podcast)\/([^/?#]+)\/?(?:[?#].*)?$/i;

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  // These pages exist in three tabs: name Home, or the link can open in another tab's place.
  const shared = SHARED.exec(path);
  if (shared) return `/(home)/${shared[1].toLowerCase()}/${shared[2]}`;
  if (!ANSWER.test(path)) return path;
  // The app was opened afresh by the link (Android had closed it): start at the beginning. Otherwise, stay put.
  return initial ? '/' : null;
}
