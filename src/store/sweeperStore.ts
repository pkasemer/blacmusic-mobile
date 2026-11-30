import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SWEEPER_OFF, type SweeperConfig } from '@/audio/music/sweeperRules';
import { persistStorage } from './storage';

interface SweeperState {
  /** What the server last said, kept so the sweeper also plays offline. */
  config: SweeperConfig;
  /** Songs counted since the last sweeper. Kept, so one that is due still plays after the app was closed. */
  songs: number;
  /** The sweeper heard last, so the others get their turn. */
  lastId: string | null;
  setConfig: (config: SweeperConfig) => void;
  countSong: () => void;
  /** A sweeper has had its turn: the count of songs starts again. */
  heard: (id: string) => void;
}

export const useSweeperStore = create<SweeperState>()(
  persist(
    (set) => ({
      config: SWEEPER_OFF,
      songs: 0,
      lastId: null,
      setConfig: (config) => set({ config }),
      countSong: () => set((s) => (s.config.everySongs > 0 ? { songs: Math.min(s.songs + 1, s.config.everySongs) } : {})),
      heard: (id) => set({ songs: 0, lastId: id }),
    }),
    { name: 'blac-sweeper-v2', storage: persistStorage },
  ),
);
