import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StreamQuality } from '@/api/blac/api';
import { persistStorage } from './storage';

export type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  themeMode: ThemeMode;
  /** Keep playing when the app is backgrounded or the screen locks. */
  backgroundPlayback: boolean;
  /** iOS: keep playing when the ringer switch is on silent. */
  playInSilentMode: boolean;
  /** Vibration feedback on taps, playback changes and errors. */
  hapticsEnabled: boolean;
  /** Notifications switched off inside Blac (the phone's own permission is separate). */
  pushOptOut: boolean;
  setPushOptOut: (value: boolean) => void;
  /** Lower the volume gradually before the sleep timer stops playback. */
  sleepFadeOut: boolean;
  /** Even out the loudness of songs, using the server's per-song gain. */
  normalizeVolume: boolean;
  /** Seconds the end of one song and the start of the next overlap and fade; 0 is off. */
  crossfadeSec: number;
  /** When the queue runs out, keep going with songs like the last one. */
  autoplay: boolean;
  setAutoplay: (value: boolean) => void;
  setCrossfadeSec: (value: number) => void;
  setNormalizeVolume: (value: boolean) => void;
  /** Music streaming quality: low data (48 kbps), standard (128) or high (256). */
  streamQuality: StreamQuality;
  /** Show the English lines under lyrics that have them. */
  showTranslations: boolean;
  setShowTranslations: (showTranslations: boolean) => void;
  setStreamQuality: (value: StreamQuality) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setBackgroundPlayback: (value: boolean) => void;
  setPlayInSilentMode: (value: boolean) => void;
  setHapticsEnabled: (value: boolean) => void;
  setSleepFadeOut: (value: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      themeMode: 'system',
      backgroundPlayback: true,
      playInSilentMode: true,
      hapticsEnabled: true,
      pushOptOut: false,
      setPushOptOut: (pushOptOut) => set({ pushOptOut }),
      sleepFadeOut: true,
      normalizeVolume: true,
      crossfadeSec: 0,
      autoplay: true,
      setAutoplay: (autoplay) => set({ autoplay }),
      setCrossfadeSec: (crossfadeSec) => set({ crossfadeSec }),
      setNormalizeVolume: (normalizeVolume) => set({ normalizeVolume }),
      streamQuality: 'medium',
      showTranslations: true,
      setShowTranslations: (showTranslations) => set({ showTranslations }),
      setStreamQuality: (streamQuality) => set({ streamQuality }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setBackgroundPlayback: (backgroundPlayback) => set({ backgroundPlayback }),
      setPlayInSilentMode: (playInSilentMode) => set({ playInSilentMode }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setSleepFadeOut: (sleepFadeOut) => set({ sleepFadeOut }),
    }),
    { name: 'blac-settings', storage: persistStorage },
  ),
);
