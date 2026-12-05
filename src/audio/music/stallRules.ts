/**
 * When the music has stopped for want of a connection, and when to try again. Kept apart from the player so it can be
 * tested.
 */

/** Waiting with nothing more arriving this long is taken as a lost connection, not a slow one. */
export const STUCK_MS = 20_000;
/** After an error from the player, and after the connection comes back, how long it gets to sort itself out. */
export const AFTER_ERROR_MS = 4000;
export const AFTER_RETURN_MS = 1500;
/** Tries at one song before it is left for the listener. */
export const MOST_TRIES = 4;

export interface Stall {
  kind: 'buffering' | 'error';
  /** Since when nothing has moved. */
  since: number;
  /** How much of the song had arrived, in seconds. */
  loaded: number;
  /** The connection was lost, or changed, while waiting; and when it was there again. */
  lost: boolean;
  backAt: number | null;
}

export interface Report {
  playing: boolean;
  buffering: boolean;
  error: boolean;
  loaded: number;
}

/**
 * What a report from the player makes of the wait. `wanted`: the listener expects to hear something (they have not
 * paused, and the queue has not run out). A pause from the lock screen or headphones shows as neither playing nor
 * waiting, and ends the wait; an error keeps it, as the player says nothing more after one.
 */
export function followStall(before: Stall | null, report: Report, wanted: boolean, now: number): Stall | null {
  if (report.playing || !wanted) return null;
  const fresh: Stall = { kind: 'buffering', since: now, loaded: report.loaded, lost: false, backAt: null };
  if (report.error) return before?.kind === 'error' ? before : { ...(before ?? fresh), kind: 'error', since: now };
  if (report.buffering) {
    if (!before) return fresh;
    // More arriving: slow, not stuck.
    return report.loaded > before.loaded + 0.5 ? { ...before, since: now, loaded: report.loaded } : before;
  }
  return before?.kind === 'error' ? before : null;
}

/** Notes what the connection is doing during a wait. `changed`: the phone moved to another network. */
export function followConnection(stall: Stall, offline: boolean, changed: boolean, now: number): Stall {
  if (offline) return { ...stall, lost: true, backAt: null };
  if (changed) return { ...stall, lost: true, backAt: now };
  return stall.lost && stall.backAt === null ? { ...stall, backAt: now } : stall;
}

export function readyToRetry(stall: Stall, offline: boolean, now: number): boolean {
  if (offline) return false;
  // Just back: a moment to pick up by itself, however long the wait has been.
  if (stall.backAt !== null) return now - stall.backAt >= AFTER_RETURN_MS;
  return now - stall.since >= (stall.kind === 'error' ? AFTER_ERROR_MS : STUCK_MS);
}
