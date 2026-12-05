/** How an artist's releases are filtered, ordered and described. Kept apart from the app so it can be tested. */
import type { Album, Track } from './types';

export type ReleaseFilter = 'all' | Album['type'];
export type ReleaseOrder = 'newest' | 'oldest';

const releasedAt = (a: Album) => Date.parse(a.releaseDate ?? '') || 0;

/** The releases of the chosen kind, by release date. Those without a date go last either way. */
export function discography(releases: Album[], filter: ReleaseFilter, order: ReleaseOrder): Album[] {
  const way = order === 'newest' ? -1 : 1;
  return releases
    .filter((a) => filter === 'all' || a.type === filter)
    .sort((a, b) => {
      const x = releasedAt(a);
      const y = releasedAt(b);
      if (!x || !y) return Number(!x) - Number(!y);
      return (x - y) * way;
    });
}

export const kindOf = (type: Album['type']) => (type === 'single' ? 'Single' : type === 'ep' ? 'EP' : 'Album');

/** "Album · 2026 · 12 songs" */
export function releaseSummary(album: Album): string {
  const year = album.releaseDate?.slice(0, 4);
  const songs = album.trackCount > 0 ? `${album.trackCount} ${album.trackCount === 1 ? 'song' : 'songs'}` : null;
  return [kindOf(album.type), year, songs].filter(Boolean).join(' · ');
}

/** Every song once, though a single may also sit on an album. */
export function eachSongOnce(lists: Track[][]): Track[] {
  const seen = new Set<string>();
  return lists.flat().filter((t) => !seen.has(t.id) && !!seen.add(t.id));
}
