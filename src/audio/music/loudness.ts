/**
 * Volume matching: the server works out, for each song, how many decibels to add or take off so that songs sound
 * about equally loud (`gainDb`, aimed at -14 LUFS). The player's volume is a number from 0 to 1.
 */
export function volumeForGain(gainDb: number | null | undefined, on: boolean): number {
  // A song that was not measured, or the setting off: leave it as it is.
  if (!on || typeof gainDb !== 'number' || !Number.isFinite(gainDb)) return 1;
  // A few songs are quieter than the target; the player can't go above full volume, so they stay at it.
  return Math.min(1, Math.max(0, 10 ** (gainDb / 20)));
}
