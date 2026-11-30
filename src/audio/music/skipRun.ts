/**
 * When a listener keeps passing over the songs the app chose (a mix, or autoplay), the ones still to come are chosen
 * again without waiting for the end of the queue. These are the rules, kept apart from the player so they can be tested.
 */

/** This many songs passed over one after another, and a new mix is chosen. */
export const SKIPS_FOR_NEW_MIX = 3;

export function createSkipRun<T>() {
  let skips = 0;
  let stayedWith: T | null = null;
  return {
    /**
     * The listener has moved forward from a song the app chose. `stayed`: it had played long enough to count as a play
     * (or finished). When it is time for a new mix, gives the last song of these they stayed with, to base it on.
     */
    movedOn(song: T, stayed: boolean): { stayedWith: T | null } | null {
      if (stayed) {
        skips = 0;
        stayedWith = song;
        return null;
      }
      skips += 1;
      if (skips < SKIPS_FOR_NEW_MIX) return null;
      skips = 0;
      return { stayedWith };
    },
    /** Another list is playing. */
    reset() {
      skips = 0;
      stayedWith = null;
    },
  };
}

/**
 * The queue with the app's choices still to come swapped for `fresh`. What has played, the playing song, and the songs
 * still to come that the listener chose (`replace` says no) stay as they are, ahead of the new ones.
 */
export function swapUpcoming<T>(queue: readonly T[], index: number, replace: (entry: T) => boolean, fresh: readonly T[]): T[] {
  return [...queue.slice(0, index + 1), ...queue.slice(index + 1).filter((x) => !replace(x)), ...fresh];
}
