import { useEffect } from 'react';
import { AppState } from 'react-native';
import { blacApi } from '@/api/blac';
import { isOffline, useNetworkStore } from '@/network/network';
import { useAuthStore } from '@/store/authStore';
import { useDownloadStore } from '@/store/downloadStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useLikesDownloadStore } from '@/store/likesDownloadStore';
import { downloadItem } from './downloads';
import { newLikes, seenAfter } from './likesRulesForDownload';

/** Who the setting belongs to when nobody is signed in (the sample data). */
export const likesOwner = (userId: string | undefined) => userId ?? 'this-phone';

/** Downloads whatever has been liked since last time, and tries again at likes whose download failed. */
async function catchUp() {
  const owner = likesOwner(useAuthStore.getState().user?.id);
  const mine = () => {
    const s = useLikesDownloadStore.getState();
    return s.on && s.ownerId === owner;
  };
  if (!mine()) return;
  const liked = useFavouritesStore.getState().ids;
  const { items } = useDownloadStore.getState();
  for (const id of liked) if (items[id]?.state === 'failed') downloadItem(items[id].item);

  const fresh = newLikes(liked, useLikesDownloadStore.getState().seen);
  const found = fresh.length > 0 ? await blacApi.getPlayables(fresh) : [];
  if (!mine()) return;
  // The likes may have changed while the new ones were looked up.
  const now = useFavouritesStore.getState().ids;
  const still = new Set(now);
  found.filter((item) => still.has(item.id)).forEach(downloadItem);
  useLikesDownloadStore.getState().note(seenAfter(now, useLikesDownloadStore.getState().seen, found.map((item) => item.id)));
}

/**
 * Mount once in the root layout. While "download my likes" is on, a new like is downloaded, also one made on another
 * phone and brought in by the server.
 */
export function useAutoDownloadLikes() {
  useEffect(() => {
    let busy = false;
    let again = false;
    const run = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        do {
          again = false;
          await catchUp().catch(() => {});
        } while (again);
      } finally {
        busy = false;
      }
    };
    void run();
    const likes = useFavouritesStore.subscribe((state, previous) => {
      if (state.ids !== previous.ids) void run();
    });
    const network = useNetworkStore.subscribe((state, previous) => {
      if (isOffline(previous) && !isOffline(state)) void run();
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
    });
    return () => {
      likes();
      network();
      appState.remove();
    };
  }, []);
}
