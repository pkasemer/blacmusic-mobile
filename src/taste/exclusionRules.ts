/** Which songs a listener has left out of their taste profile, and what the server still has to be told. */

export interface Exclusion {
  excluded: boolean;
  /** The server has this choice. */
  synced: boolean;
}

export type Exclusions = Record<string, Exclusion>;

/** Choices the server does not have yet. */
export const unsent = (choices: Exclusions) => Object.entries(choices).filter(([, c]) => !c.synced);

/** Marks a choice as received, unless the listener changed their mind while it was on its way. */
export function received(choices: Exclusions, trackId: string, excluded: boolean): Exclusions {
  const now = choices[trackId];
  if (!now || now.excluded !== excluded) return choices;
  const next = { ...choices };
  // Once the server knows a song is back in, there is nothing left to remember about it.
  if (excluded) next[trackId] = { excluded, synced: true };
  else delete next[trackId];
  return next;
}

/** The server's list (it may come from another phone), with the choices it has not had yet on top. */
export function merged(local: Exclusions, serverIds: string[]): Exclusions {
  const next: Exclusions = {};
  for (const id of serverIds) next[id] = { excluded: true, synced: true };
  for (const [id, choice] of unsent(local)) next[id] = choice;
  return next;
}
