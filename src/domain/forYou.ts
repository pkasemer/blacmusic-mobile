/**
 * What the personal sections on Home are built from. Only what the listener did counts (finished, replayed, liked,
 * followed), and nothing about a song left out of their taste profile. Kept apart from the app so it can be tested.
 */
import { isRejected, type SongTaste } from '@/onboarding/yourSoundRules';
import type { Album, Track } from './types';

export interface Heard extends SongTaste {
  /** Epoch ms something was last noted about the song. */
  at: number;
}

export interface Seed {
  trackId: string;
  /** Liked, as against only played through: it decides the words above the mix. */
  liked: boolean;
}

/** More than are shown, as some may turn out to be by the same artist or no longer on Blac. */
const SEEDS_LOOKED_AT = 8;
export const MIXES_SHOWN = 2;
/** A mix with fewer songs than this is not worth a place on Home. */
export const SMALLEST_MIX = 5;
/** "Your artists" appears once there are this many. */
export const FEWEST_ARTISTS = 3;
/** Following an artist counts about as much as liking one of their songs. */
const FOLLOW_SCORE = 3;

/** Songs a mix could be chosen from: lately finished or liked, newest first, then older likes. */
export function mixSeeds(tastes: Record<string, Heard>, likedIds: string[], excluded: (trackId: string) => boolean): Seed[] {
  const lately = Object.entries(tastes)
    .filter(([, t]) => (t.completed > 0 || t.liked) && !isRejected(t))
    .sort(([, a], [, b]) => b.at - a.at)
    .map(([trackId, t]) => ({ trackId, liked: t.liked }));
  // The newest likes are at the end of the list.
  const likes = [...likedIds].reverse().filter((id) => id.startsWith('trk_') && !isRejected(tastes[id])).map((trackId) => ({ trackId, liked: true }));
  const seen = new Set<string>();
  return [...lately, ...likes].filter((s) => !excluded(s.trackId) && !seen.has(s.trackId) && seen.add(s.trackId)).slice(0, SEEDS_LOOKED_AT);
}

/** The songs to make mixes from: the first ones by different artists. */
export function seedTracks(seeds: Seed[], tracks: Track[]): { track: Track; liked: boolean }[] {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const artists = new Set<string>();
  return seeds
    .flatMap((s) => {
      const track = byId.get(s.trackId);
      if (!track || artists.has(track.artistId)) return [];
      artists.add(track.artistId);
      return [{ track, liked: s.liked }];
    })
    .slice(0, MIXES_SHOWN);
}

/**
 * The artists the listener returns to most, best first. Empty until they have really listened to someone (a list of
 * only who they follow is in the Library already) and there are enough to make a row.
 */
export function yourArtists(
  tastes: Record<string, SongTaste>,
  followedIds: string[],
  excluded: (trackId: string) => boolean,
  limit = 8,
): string[] {
  const score = new Map<string, number>();
  let listened = false;
  for (const [trackId, t] of Object.entries(tastes)) {
    if (!t.artistId || excluded(trackId)) continue;
    const worth = t.completed + 2 * t.replays + (t.liked ? 3 : 0) - t.skipped;
    if (worth > 0) listened = true;
    score.set(t.artistId, (score.get(t.artistId) ?? 0) + worth);
  }
  for (const id of new Set(followedIds)) score.set(id, (score.get(id) ?? 0) + FOLLOW_SCORE);
  const ranked = [...score].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
  return listened && ranked.length >= FEWEST_ARTISTS ? ranked : [];
}

const releasedAt = (a: Album) => Date.parse(a.releaseDate ?? '') || 0;

/** The newest release of each artist, newest first, leaving out those shown already. */
export function latestReleases(lists: Album[][], shown: ReadonlySet<string>): Album[] {
  return lists
    .flatMap((albums) => {
      const newest = [...albums].sort((a, b) => releasedAt(b) - releasedAt(a))[0];
      return newest && !shown.has(newest.id) ? [newest] : [];
    })
    .sort((a, b) => releasedAt(b) - releasedAt(a));
}
