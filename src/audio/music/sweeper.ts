/**
 * The sweepers' settings, their files on the phone, and the player it is heard through. It is not a song: it has a player
 * of its own, outside the queue, so nothing counts or lists it. While it has the lock screen, next, previous and
 * scrubbing are switched off there, in notifications, and on headphones and car controls.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { API_URL, PLATFORM_HEADERS, reachable } from '@/api/blac/config';
import { useSweeperStore } from '@/store/sweeperStore';
import { useSettingsStore } from '@/store/settingsStore';
import { volumeForGain } from './loudness';
import { inTurn, readSweeperConfig, SWEEPER_OFF, type SweeperConfig } from './sweeperRules';

/** The settings are asked for again after this long, when the app comes back to the front. */
const ASK_AGAIN_MS = 30 * 60 * 1000;
/** Audio that has not started this long after being asked to is given up on, so the music is never stuck behind it. */
const GIVE_UP_AFTER_MS = 5000;

const folder = () => new Directory(Paths.document, 'blac-sweeper');
const nameOf = (id: string) => `${id.replace(/[^\w-]/g, '_')}.mp3`;
const fileOf = (id: string) => new File(folder(), nameOf(id));

let askedAt = 0;
let asking: Promise<void> | null = null;

/** Saves the listed audio on the phone, and drops what is no longer listed. */
async function keepFiles({ sweepers }: SweeperConfig) {
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const wanted = new Set(sweepers.map((x) => nameOf(x.id)));
  for (const entry of dir.list()) if (!wanted.has(entry.name)) entry.delete();
  for (const sweeper of sweepers) {
    if (fileOf(sweeper.id).exists) continue;
    try {
      const part = new File(dir, 'new.part');
      await File.downloadFileAsync(reachable(sweeper.url) ?? sweeper.url, part, { idempotent: true });
      part.rename(nameOf(sweeper.id));
    } catch {
      // This one waits for a later try; the others can still be heard.
    }
  }
}

async function ask() {
  try {
    const answer = await fetch(`${API_URL}/v1/sweeper`, { headers: PLATFORM_HEADERS });
    useSweeperStore.getState().setConfig(answer.ok ? readSweeperConfig(await answer.json()) : SWEEPER_OFF);
  } catch {
    // No connection: what the server said last still holds.
  }
  try {
    await keepFiles(useSweeperStore.getState().config);
  } catch {
    // Without a file there is no sweeper until a later try gets one.
  }
}

function refreshSweeper() {
  if (!API_URL || asking) return;
  askedAt = Date.now();
  asking = ask().finally(() => {
    asking = null;
  });
}

/** Mount once in the root layout, after the stores have loaded. */
export function useSweeperSettings() {
  useEffect(() => {
    refreshSweeper();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - askedAt > ASK_AGAIN_MS) refreshSweeper();
    });
    return () => appState.remove();
  }, []);
}

/** The sweeper whose turn it is, among those switched on and saved on the phone. */
export function nextSweeper(): { id: string; uri: string; durationSec: number; gainDb?: number } | null {
  const { config, lastId } = useSweeperStore.getState();
  try {
    for (const { id, durationMs, gainDb } of inTurn(config.sweepers, lastId)) {
      const file = fileOf(id);
      if (file.exists) return { id, uri: file.uri, durationSec: durationMs / 1000, gainDb };
    }
  } catch {
    // The files cannot be looked at: no sweeper.
  }
  return null;
}

export interface SweeperAudio {
  play: () => void;
  pause: () => void;
  /** Lets go of the player. Call once the music has the lock screen back, or when everything stops. */
  release: () => void;
}

/**
 * Plays the sweeper. `onDone` is called once: when it ends, or when it cannot be played.
 */
export function playSweeperAudio(
  uri: string,
  gainDb: number | undefined,
  events: { onProgress: (positionSec: number, durationSec: number, playing: boolean) => void; onDone: () => void },
): SweeperAudio | null {
  let over = false;
  let released = false;
  let started = false;
  let giveUp: ReturnType<typeof setTimeout> | undefined;

  const done = () => {
    if (over) return;
    over = true;
    clearTimeout(giveUp);
    events.onDone();
  };

  try {
    // Sound stays on the phone and goes to an AirPlay speaker from there, like the music. The audio session is kept
    // while it is paused, so it can be resumed with the app in the background.
    const player = createAudioPlayer({ uri }, { updateInterval: 250, keepAudioSessionActive: true, allowsExternalPlayback: false });
    // As loud as the songs, like they are.
    player.volume = volumeForGain(gainDb, useSettingsStore.getState().normalizeVolume);

    const watchStart = () => {
      clearTimeout(giveUp);
      started = false;
      giveUp = setTimeout(() => {
        if (!started) done();
      }, GIVE_UP_AFTER_MS);
    };

    player.addListener('playbackStatusUpdate', (status) => {
      if (over) return;
      if (status.playing) started = true;
      if (status.didJustFinish) {
        done();
        return;
      }
      events.onProgress(status.currentTime, status.duration, status.playing);
    });

    // Nothing but play and pause: no next, previous or skipping, and no scrubbing.
    player.setActiveForLockScreen(
      true,
      { title: 'Blac Music', artist: 'Your music carries on in a moment' },
      { showNextTrack: false, showPreviousTrack: false, showSeekForward: false, showSeekBackward: false, isLiveStream: true },
    );
    watchStart();
    player.play();

    return {
      play() {
        watchStart();
        player.play();
      },
      pause() {
        clearTimeout(giveUp);
        player.pause();
      },
      release() {
        if (released) return;
        released = true;
        over = true;
        clearTimeout(giveUp);
        try {
          player.pause();
          player.remove();
        } catch {
          // Already gone.
        }
      },
    };
  } catch {
    return null;
  }
}
