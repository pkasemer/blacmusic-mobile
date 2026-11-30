import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Exclusions } from '@/taste/exclusionRules';
import { useAuthStore } from './authStore';
import { persistStorage } from './storage';

interface TasteState {
  /** Each account's choices, so another person on this phone has their own, and none are lost by signing out. */
  byUser: Record<string, Exclusions>;
  change: (userId: string, change: (choices: Exclusions) => Exclusions) => void;
}

export const useTasteStore = create<TasteState>()(
  persist(
    (set) => ({
      byUser: {},
      change: (userId, change) => set((s) => ({ byUser: { ...s.byUser, [userId]: change(s.byUser[userId] ?? {}) } })),
    }),
    { name: 'blac-taste-v1', storage: persistStorage },
  ),
);

/** `true` while the signed-in listener has left this song out of their taste profile. */
export function isExcluded(trackId: string): boolean {
  const userId = useAuthStore.getState().user?.id;
  return !!userId && useTasteStore.getState().byUser[userId]?.[trackId]?.excluded === true;
}

export function useIsExcluded(trackId: string): boolean {
  const userId = useAuthStore((s) => s.user?.id);
  return useTasteStore((s) => !!userId && s.byUser[userId]?.[trackId]?.excluded === true);
}
