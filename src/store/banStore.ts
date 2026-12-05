import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface BanState {
  /** An account on this phone was found to be suspended. */
  suspended: boolean;
  /** The server's private link about it. Held only while the app is open: it is never written to the phone. */
  appealUrl: string | null;
  show: (appealUrl: string | null) => void;
  clear: () => void;
}

export const useBanStore = create<BanState>()(
  persist(
    (set) => ({
      suspended: false,
      appealUrl: null,
      show: (appealUrl) => set({ suspended: true, appealUrl }),
      clear: () => set({ suspended: false, appealUrl: null }),
    }),
    { name: 'blac-ban-notice-v2', storage: persistStorage, partialize: ({ suspended }) => ({ suspended }) },
  ),
);
