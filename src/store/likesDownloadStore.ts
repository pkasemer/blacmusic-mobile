import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface LikesDownloadState {
  /** New likes download by themselves. */
  on: boolean;
  /** Whose likes: another account on this phone does not take the setting over. */
  ownerId: string | null;
  /** Likes already dealt with, so one whose download the listener removed is not fetched again. */
  seen: string[];
  start: (ownerId: string, seen: string[]) => void;
  stop: () => void;
  note: (seen: string[]) => void;
}

export const useLikesDownloadStore = create<LikesDownloadState>()(
  persist(
    (set) => ({
      on: false,
      ownerId: null,
      seen: [],
      start: (ownerId, seen) => set({ on: true, ownerId, seen }),
      stop: () => set({ on: false, ownerId: null, seen: [] }),
      note: (seen) => set({ seen }),
    }),
    { name: 'blac-likes-download-v1', storage: persistStorage },
  ),
);
