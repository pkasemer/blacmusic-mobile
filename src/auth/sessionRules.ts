/** When a session is over, and what that means for what is on the phone. Kept apart so it can be tested. */

/**
 * Why the app is signed out. `rejected`: the server would not renew the session (it had run out, or the phone held an
 * old key, for instance after a crash). The listener did not ask for it. `user`: they did, or the account is gone or
 * banned.
 */
export type SessionEnd = 'user' | 'rejected';

/**
 * What the server's refusal to renew means: `null` keeps the session (try again later). Only a clear "no" ends it;
 * anything else (a server fault, a busy server, a wrong address, a Wi-Fi sign-in page) must not sign anyone out.
 */
export function endForRefusal(status: number, code: string | undefined): SessionEnd | null {
  if (status === 401) return 'rejected';
  if (status === 403 && code === 'account_banned') return 'user';
  return null;
}

/**
 * The link the server sends with `account_banned`, to a page saying why and taking a request to look again. Only a
 * secure web link is ever opened.
 */
export function appealUrlOf(details: unknown): string | null {
  const url = (details as { appealUrl?: unknown } | null | undefined)?.appealUrl;
  return typeof url === 'string' && /^https:\/\/[^\s]+$/.test(url) ? url : null;
}

/**
 * Downloads stay on the phone when the session ended without being asked to. They are kept for that account alone:
 * anyone else signing in has them removed.
 */
export const mustRemoveKept = (keptFor: string | null, signingIn: string) => keptFor !== null && keptFor !== signingIn;
