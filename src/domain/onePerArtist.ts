/** The first of each artist's, keeping the order (the server lists the closest first). */
export function onePerArtist<T extends { artistId: string }>(releases: T[]): T[] {
  const seen = new Set<string>();
  return releases.filter((r) => (seen.has(r.artistId) ? false : (seen.add(r.artistId), true)));
}
