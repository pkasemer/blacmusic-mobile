import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { API_URL } from '@/api/blac/config';
import { setUnreachableListener } from '@/api/blac/http';
import { createReachWatch } from './reach';

/**
 * Device connectivity, from `expo-network`, in one small store, and whether the internet really works: a phone can be on
 * Wi-Fi or mobile data that reaches nothing (no bundle left, a router with no line). `offline` covers both.
 *
 *
 * `expo-network` has a native part. It is loaded lazily inside a try/catch, so an installed build
 * that does not include it yet keeps working: there are simply no network events, and playback falls
 * back to the supervisor's own retry loop.
 */
type NetworkModule = typeof import('expo-network');

let Network: NetworkModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Network = require('expo-network') as NetworkModule;
} catch {
  Network = null;
}

interface NetworkStore {
  /** `true` online, `false` offline, `null` until the first reading. */
  online: boolean | null;
  /** Connection kind, e.g. "WIFI" or "CELLULAR". Changes when you move between networks. */
  type: string | null;
  /** `false` after Blac could not be reached over a connection the phone says it has. */
  reachable: boolean;
  set: (state: { online: boolean; type: string | null }) => void;
  setReachable: (reachable: boolean) => void;
}

export const useNetworkStore = create<NetworkStore>()((set) => ({
  online: null,
  type: null,
  reachable: true,
  set: ({ online, type }) =>
    set((current) => (current.online === online && current.type === type ? current : { online, type })),
  setReachable: (reachable) => set((current) => (current.reachable === reachable ? current : { reachable })),
}));

/** No connection at all, or one that does not reach Blac: the app then shows what is on the phone. */
export const isOffline = (state: { online: boolean | null; reachable: boolean }) => state.online === false || !state.reachable;

export const useIsOffline = () => useNetworkStore(isOffline);

const PROBE_TIMEOUT_MS = 8000;

/** Whether Blac answers at all. Any answer counts. */
async function probe(): Promise<boolean> {
  if (!API_URL) return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(`${API_URL}/healthz`, { signal: controller.signal, cache: 'no-store' });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const reach = createReachWatch({ probe, onChange: (reachable) => useNetworkStore.getState().setReachable(reachable) });

/** For a "Try again" button: looks at the connection and asks Blac now. */
export async function retryConnection(): Promise<void> {
  await refreshNetwork();
  await reach.check();
}

/** Reads a network event. Unknown reachability is treated as online; only an explicit `false` is offline. */
function toState(state: { type?: string; isConnected?: boolean; isInternetReachable?: boolean }) {
  return {
    online: state.isConnected !== false && state.isInternetReachable !== false,
    type: state.type ?? null,
  };
}

/** Asks the system right now. `true`/`false`, or `null` when this build can't tell. */
export async function readOnlineNow(): Promise<boolean | null> {
  if (!Network) return null;
  try {
    return toState(await Network.getNetworkStateAsync()).online;
  } catch {
    return null;
  }
}

/** Re-reads the connection into the store (e.g. when the app comes back to the foreground). */
export async function refreshNetwork() {
  if (!Network) return;
  try {
    useNetworkStore.getState().set(toState(await Network.getNetworkStateAsync()));
  } catch {
    // Keep the last known state.
  }
}

/** Starts listening for network changes. Returns the cleanup function. */
export function startNetworkWatcher(): () => void {
  if (!Network) return () => {};
  const { set } = useNetworkStore.getState();

  Network.getNetworkStateAsync()
    .then((state) => set(toState(state)))
    .catch(() => {});
  const subscription = Network.addNetworkStateListener((state) => set(toState(state)));
  return () => subscription.remove();
}

/** Mount once in the root layout. */
export function useNetworkWatcher() {
  useEffect(() => {
    const stop = startNetworkWatcher();
    // A request that could not get through is a reason to look; so is changing network or coming back to the app.
    setUnreachableListener(() => void reach.suspect());
    const unwatch = useNetworkStore.subscribe((state, previous) => {
      if (state.online !== previous.online || state.type !== previous.type) void reach.check();
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status === 'active' && !useNetworkStore.getState().reachable) void reach.check();
    });
    return () => {
      stop();
      unwatch();
      appState.remove();
      setUnreachableListener(null);
      reach.stop();
    };
  }, []);
}
