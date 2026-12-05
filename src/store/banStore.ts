import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

interface BanState {
  /** An account on this phone was found to be suspended, with the server's link about it if it gave one. */
  notice: { appealUrl: string | null } | null;
  show: (appealUrl: string | null) => void;
  clear: () => void;
}

export const useBanStore = create<BanState>()(
  persist(
    (set) => ({
      notice: null,
      show: (appealUrl) => set({ notice: { appealUrl } }),
      clear: () => set({ notice: null }),
    }),
    { name: 'blac-ban-notice-v1', storage: persistStorage },
  ),
);
