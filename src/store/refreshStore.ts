import { create } from 'zustand';

/** How many pulled-to-refresh loads are under way, for the spinning logo that stands in for the system's spinner. */
export const useRefreshStore = create<{ running: number; began: () => void; ended: () => void }>()((set) => ({
  running: 0,
  began: () => set((s) => ({ running: s.running + 1 })),
  ended: () => set((s) => ({ running: Math.max(0, s.running - 1) })),
}));
