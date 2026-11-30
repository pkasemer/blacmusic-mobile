import { useEffect } from 'react';
import { AppState } from 'react-native';
import { ApiError, apiRequest } from '@/api/blac/http';
import { useAuthStore } from '@/store/authStore';
import { useListeningStore } from '@/store/listeningStore';
import { useTasteStore } from '@/store/tasteStore';
import { merged, received, unsent } from './exclusionRules';

/**
 * "Exclude from my taste profile": the choice counts on this phone at once (no listening signals are recorded for the
 * song) and is sent to the server, which builds the taste profile. Without a connection, or while the server cannot do
 * this yet, it is kept and sent later.
 */

const PATH = '/v1/me/taste-exclusions';
const userId = () => useAuthStore.getState().user?.id;

export function setExcluded(trackId: string, excluded: boolean) {
  const me = userId();
  if (!me) return;
  useTasteStore.getState().change(me, (choices) => ({ ...choices, [trackId]: { excluded, synced: false } }));
  if (excluded) forgetSignals(trackId);
  void syncExclusions();
}

/** Drops what this phone had noted about the song and not yet sent. */
function forgetSignals(trackId: string) {
  const { pending, tastes, draft, sent, setDraft } = useListeningStore.getState();
  sent(pending.filter((e) => e.trackId === trackId).map((e) => e.id));
  if (draft?.trackId === trackId) setDraft(null);
  if (tastes[trackId]) useListeningStore.setState(({ tastes: all }) => ({ tastes: Object.fromEntries(Object.entries(all).filter(([id]) => id !== trackId)) }));
}

async function run(me: string) {
  const choices = () => useTasteStore.getState().byUser[me] ?? {};
  for (const [trackId, choice] of unsent(choices())) {
    if (userId() !== me) return;
    await apiRequest<void>(`${PATH}/${encodeURIComponent(trackId)}`, { method: choice.excluded ? 'PUT' : 'DELETE' });
    useTasteStore.getState().change(me, (all) => received(all, trackId, choice.excluded));
  }
  const { trackIds } = await apiRequest<{ trackIds: string[] }>(PATH);
  if (userId() === me) useTasteStore.getState().change(me, (all) => merged(all, trackIds));
}

let running: Promise<void> | null = null;
let again = false;

/** Sends what the server has not had, then reads its list. Safe to call often. */
export function syncExclusions(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const me = userId();
      if (!me) return;
      // Offline, or the server cannot do this yet (404): the choices wait for the next time.
      await run(me).catch((error: unknown) => {
        if (!(error instanceof ApiError)) throw error;
      });
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Mount once while someone is signed in. */
export function useTasteExclusions(active: boolean) {
  const me = useAuthStore((s) => s.user?.id);
  useEffect(() => {
    if (!active || !me) return;
    void syncExclusions();
    const appState = AppState.addEventListener('change', (status) => {
      if (status === 'active') void syncExclusions();
    });
    return () => appState.remove();
  }, [active, me]);
}
