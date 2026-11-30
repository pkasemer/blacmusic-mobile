/**
 * Google sign-in and YouTube connect come back to the app as `blacmusic://…` links. They are answers, not pages: the
 * screen that opened the browser reads them, so Expo Router must not try to open them as a screen.
 */
const ANSWER = /^blacmusic:\/\/(auth\/google|youtube\/connected)(?=[/?#]|$)/i;

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!ANSWER.test(path)) return path;
  // The app was opened afresh by the link (Android had closed it): start at the beginning. Otherwise, stay put.
  return initial ? '/' : null;
}
