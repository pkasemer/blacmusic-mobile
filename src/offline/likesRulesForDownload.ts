/** Which likes are new to "download my likes", and what is remembered afterwards. Kept apart so it can be tested. */

/** Likes not dealt with yet. */
export function newLikes(liked: string[], seen: string[]): string[] {
  const known = new Set(seen);
  return liked.filter((id) => !known.has(id));
}

/**
 * What to remember: the likes dealt with before and just now. One no longer liked is forgotten, so liking it again
 * downloads it again; one that could not be looked up is left out, to be tried later.
 */
export function seenAfter(liked: string[], seen: string[], handled: string[]): string[] {
  const known = new Set([...seen, ...handled]);
  return liked.filter((id) => known.has(id));
}
