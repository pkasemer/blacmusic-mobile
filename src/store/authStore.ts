import { create } from 'zustand';
import type { SessionEnd } from '@/auth/sessionRules';
import { persist } from 'zustand/middleware';
import { secureStorage } from './secureStorage';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin' | string;
  emailVerified: boolean;
  /** The profile picture (also the artist picture), or absent when none is set. */
  avatarUrl?: string | null;
  /** False for accounts made with Apple or Google only: they have no password to type. */
  hasPassword?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  /** Epoch ms when the access token stops working. */
  accessExpiresAt: number | null;
  refreshToken: string | null;
  /** Why the last session ended. Not saved. */
  endedBy: SessionEnd;
  setSession: (session: { user?: AuthUser; accessToken: string; accessExpiresAt: number; refreshToken: string }) => void;
  setUser: (user: AuthUser) => void;
  clear: (why?: SessionEnd) => void;
}

/** The signed-in account and its tokens. Kept in the system keychain where available. */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      accessExpiresAt: null,
      refreshToken: null,
      endedBy: 'user',
      setSession: ({ user, accessToken, accessExpiresAt, refreshToken }) =>
        set((s) => ({ user: user ?? s.user, accessToken, accessExpiresAt, refreshToken })),
      setUser: (user) => set({ user }),
      clear: (why = 'user') => set({ user: null, accessToken: null, accessExpiresAt: null, refreshToken: null, endedBy: why }),
    }),
    {
      name: 'blac-auth',
      storage: secureStorage,
      partialize: ({ user, accessToken, accessExpiresAt, refreshToken }) => ({ user, accessToken, accessExpiresAt, refreshToken }),
    },
  ),
);

export const useIsSignedIn = () => useAuthStore((s) => s.refreshToken !== null);
