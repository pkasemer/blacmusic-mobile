/** The longest crossfade a listener can pick, in seconds. */
export const MAX_CROSSFADE_SEC = 12;

/**
 * How long the fade between two songs lasts, in seconds: what the listener picked, but never more than a third of
 * either song (so a short song is not mostly fade), and never so long it would run past the end of the song playing.
 * 0 means no crossfade: the songs follow each other as usual.
 */
export function crossfadeLength(setting: number, songLeftSec: number, songSec: number, nextSongSec: number): number {
  if (!(setting > 0)) return 0;
  const third = (sec: number) => (sec > 0 ? sec / 3 : Infinity);
  const length = Math.min(setting, MAX_CROSSFADE_SEC, third(songSec), third(nextSongSec), songLeftSec - 0.5);
  return Number.isFinite(length) && length >= 1 ? length : 0;
}

/**
 * Volumes, from 0 to 1, of the song fading out and the one fading in, `progress` (0 to 1) of the way through. They add
 * up in power rather than in volume, so the middle of the fade is not quieter than the ends.
 */
export function fadeLevels(progress: number): { out: number; in: number } {
  const p = Math.min(1, Math.max(0, progress));
  return { out: Math.cos((p * Math.PI) / 2), in: Math.sin((p * Math.PI) / 2) };
}
