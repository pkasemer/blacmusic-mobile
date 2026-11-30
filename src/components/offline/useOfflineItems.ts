import { useMemo, useState } from 'react';
import { offlineItems } from '@/domain/offline';
import { useDownloadStore } from '@/store/downloadStore';

/** What can be played with no connection, newest first. */
export function useOfflineItems() {
  const downloads = useDownloadStore((s) => s.items);
  // The moment the screen opened: downloads are checked for running out against it.
  const [now] = useState(() => Date.now());
  return useMemo(() => offlineItems(downloads, now), [downloads, now]);
}
