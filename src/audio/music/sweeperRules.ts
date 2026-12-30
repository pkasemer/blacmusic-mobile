/**
 * The rules for the sweeper, the short piece of Blac Music audio heard after every few songs. Kept apart from the player
 * so they can be tested on their own.
 */
import type { RepeatMode } from './queue';

/** A song counts as a play after this many seconds of listening (or half of it, for very short ones). */
const COUNT_AFTER_SEC = 30;

export const secondsToCount = (durationSec: number) =>
  durationSec > 0 && durationSec < 60 ? Math.max(10, durationSec / 2) : COUNT_AFTER_SEC;

export interface Sweeper {
  id: string;
  url: string;
  durationMs: number;
  /** Decibels to apply so it is about as loud as the songs. Absent: apply nothing. */
  gainDb?: number;
}

export interface SweeperConfig {
  /** A sweeper follows this many songs. 0: switched off. */
  everySongs: number;
  /** Played in turn, in this order. */
  sweepers: Sweeper[];
}

export const SWEEPER_OFF: SweeperConfig = { everySongs: 0, sweepers: [] };

function readSweeper(value: unknown): Sweeper | null {
  const { id, url, durationMs, gainDb } = (value ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !id || typeof url !== 'string' || !url) return null;
  return {
    id,
    url,
    durationMs: typeof durationMs === 'number' && durationMs > 0 ? durationMs : 0,
    ...(typeof gainDb === 'number' && Number.isFinite(gainDb) ? { gainDb } : {}),
  };
}

/**
 * The server's answer to `GET /v1/sweeper`. A server without the `sweepers` list names its one `sweeper`. Anything
 * that does not make sense means no sweeper.
 */
export function readSweeperConfig(body: unknown): SweeperConfig {
  const { everySongs, sweepers, sweeper } = (body ?? {}) as { everySongs?: unknown; sweepers?: unknown; sweeper?: unknown };
  const listed = (Array.isArray(sweepers) ? sweepers : [sweeper]).map(readSweeper).filter((x) => x !== null);
  if (typeof everySongs !== 'number' || !(everySongs >= 1) || listed.length === 0) return SWEEPER_OFF;
  return { everySongs: Math.floor(everySongs), sweepers: listed };
}

/**
 * The sweepers in the order to try them: from the one after the last heard, round to it again. One that is no longer
 * listed starts the round from the top.
 */
export function inTurn(sweepers: Sweeper[], lastId: string | null): Sweeper[] {
  const next = sweepers.findIndex((x) => x.id === lastId) + 1;
  return [...sweepers.slice(next), ...sweepers.slice(0, next)];
}

export const isDue = (count: number, everySongs: number) => everySongs > 0 && count >= everySongs;

/** This close to the end of a song, it counts as having finished. */
const FINISHED_WITHIN_SEC = 2;
/** The most listening one report can add: more time than this between reports was not watched. */
const MOST_PER_REPORT_MS = 2000;

/**
 * Watches the song in the player and says when a listen of it counts towards the next sweeper: after enough listening,
 * or on finishing. Each listen counts once. `key` is the song's place in the queue (`null` for anything but a song).
 */
export function createSongCounter() {
  let current: { key: object; durationSec: number; heardMs: number; at: number; positionSec: number; playing: boolean; counted: boolean } | null = null;

  const reachedEnd = () => !!current && current.durationSec > 0 && current.positionSec >= current.durationSec - FINISHED_WITHIN_SEC;

  /** Counts the listen under way, if it has not been. */
  function count(): boolean {
    if (!current || current.counted) return false;
    current.counted = true;
    return true;
  }

  return {
    /** What the player is doing now. `true` when this listen has just earned its count. */
    tick(key: object | null, playing: boolean, positionSec: number, durationSec: number, now: number): boolean {
      if (!key) {
        current = null;
        return false;
      }
      // Back at the beginning after reaching the end: a song on repeat has started another listen.
      const again = current?.key === key && playing && positionSec < FINISHED_WITHIN_SEC && reachedEnd();
      if (!current || current.key !== key || again) {
        current = { key, durationSec, heardMs: 0, at: now, positionSec, playing, counted: false };
        return false;
      }
      if (current.playing && playing) current.heardMs += Math.max(0, Math.min(MOST_PER_REPORT_MS, now - current.at));
      current.at = now;
      current.playing = playing;
      // A report that it has stopped can come with the position already back at zero.
      if (playing || positionSec > 0) current.positionSec = positionSec;
      return current.heardMs >= secondsToCount(current.durationSec) * 1000 && count();
    },
    /** The song ran out. `true` if that is what earned its count. */
    finished: () => count(),
    /** The player moved to another song. `true` if the one left had reached its end without being counted yet. */
    left(): boolean {
      const earned = reachedEnd() && count();
      current = null;
      return earned;
    },
    hasCounted: (key: object) => current?.key === key && current.counted,
    reset() {
      current = null;
    },
  };
}

/** The place in the queue the player moves to when the song at `index` runs out, or `null` if it stops there. */
export function placeAfter(index: number, length: number, repeat: RepeatMode): number | null {
  if (repeat === 'one') return index;
  if (index + 1 < length) return index + 1;
  return repeat === 'all' && length > 0 ? 0 : null;
}
