import { AppState } from 'react-native';
import { Alert } from '@/utils/alert';
import { createAudioPlayer, createAudioPlaylist, type AudioPlayer, type AudioPlaylist, type AudioSource as ExpoAudioSource } from 'expo-audio';
import { artistLine } from '@/domain/artists';
import { blacApi } from '@/api/blac';
import type { Playable, Track } from '@/domain/types';
import { localUriFor } from '@/store/downloadStore';
import { isOffline, useNetworkStore } from '@/network/network';
import { useMusicStore } from '@/store/musicStore';
import { useSettingsStore } from '@/store/settingsStore';
import { volumeForGain } from './loudness';
import { crossfadeLength, fadeLevels } from './crossfade';
import { useSweeperStore } from '@/store/sweeperStore';
import { showToast } from '@/store/toastStore';
import { haptics } from '@/utils/haptics';
import { keepPlaybackOnPhone, loadedUpTo } from '../../../modules/blac-audio-buffer';
import { cancelPreload, clearPreloads, fileIsThere, isPreloadFile, preloadedUri, startPreload } from './preload';
import { fetchMix, rememberMix } from './mixData';
import { emitPlayerEvent } from './playerEvents';
import { createSkipRun, swapUpcoming } from './skipRun';
import type { PlaybackSource } from './source';
import { followConnection, followStall, MOST_TRIES, readyToRetry, type Report, type Stall } from './stallRules';
import { nextSweeper, playSweeperAudio, type SweeperAudio } from './sweeper';
import { createSongCounter, isDue, placeAfter } from './sweeperRules';
import {
  autoplayDue,
  jumpKeepingQueued,
  moveUpcoming,
  nextRepeatMode,
  placeInList,
  queuedAhead,
  queueSlot,
  restoreUpcoming,
  shuffled,
  shuffleUpcoming,
  stillWaiting,
  withQueued,
  type RepeatMode,
} from './queue';

/**
 * On-demand player for music and podcast episodes, built on expo-audio's native `AudioPlaylist`.
 * The native playlist handles gapless moves, next/previous and the lock screen / notification buttons.
 * This file keeps it in step with the queue shown in the UI (`musicStore`) and adds shuffle, repeat and "Add to queue".
 *
 * Never use the native `insert`: on iPhone it rebuilds the whole playlist, which starts the playing song over. Adding
 * at the end and removing songs still to come are the two changes that leave the playing song alone, so a song is put
 * in the middle by taking off what follows that spot and adding it back after the new song.
 *
 * Offline: an item that has a finished, unexpired download plays from the local file instead of streaming.
 * Streaming: the backend's links expire after about an hour, so a link is fetched when an item is queued
 * and renewed before it runs out (see `resolveSource`).
 */

/** A second tap on Previous within this long of the first goes to the song before. */
const PREVIOUS_AGAIN_MS = 4000;
/** A queued link is renewed once it has less than this left. */
const REFRESH_AHEAD_MS = 10 * 60 * 1000;
// The next song is preloaded once the playing one is this far ahead of itself, or has little left to play. Without
// knowing how much has arrived, once it has played this long.
const AHEAD_ENOUGH_SEC = 20;
const NEARLY_OVER_SEC = 30;
const PLAYED_ENOUGH_SEC = 10;
/** This close to the end, the next song is left as it is: changing it now could be heard. */
const TOO_LATE_TO_SWAP_SEC = 4;
/** The native player has to be given every later song again to change the next one, too much work for longer queues. */
const LONGEST_TAIL_TO_PRELOAD = 100;

let playlist: AudioPlaylist | null = null;
/** Bumped on every full reload or stop, so a slow reload that has been replaced can tell and give up. */
let loadSeq = 0;
/** Same idea for rebuilding only the upcoming part of the queue. */
let upcomingSeq = 0;
/** The queue being loaded into the native player right now, if any. */
let loading: Promise<void> = Promise.resolve();
/** Bumped when the player stops, so a song still on its way into the queue is not added to what plays next. */
let session = 0;
/** The queue entries autoplay has already looked beyond (so each is asked about once). */
let autoplayAsked = new WeakSet<Playable>();
/** After a failed look for more songs, when to try again. */
let autoplayRetryAt = 0;
const AUTOPLAY_RETRY_MS = 30_000;
/** Songs go into the queue one at a time, in the order they were asked for. */
let additions: Promise<void> = Promise.resolve();
/** The listener paused: the player is not waiting for anything, even if little of the song has arrived. */
let pausedHere = false;
/** The last song of the queue has finished. */
let queueEnded = false;
/** A queue is being put into the native player, which may still be showing the one before. */
let switching = false;
/** What each entry was given to the native player as: a stream link, or a file on the phone. */
const nativeUri = new WeakMap<Playable, string>();

const skips = createSkipRun<Track>();
/** Bumped when another list is chosen, so a new mix still on its way is not put into it. */
let listSeq = 0;
/** A new mix is being chosen. */
let choosingAgain = false;

/** The song Previous last took to its start, and when. */
let restarted: { song: Playable; at: number } | null = null;
/** Set while the app itself steps back a song, so a move to the song before that the phone made can be told apart. */
let steppingBack = false;
/** The listener asked for the song after the last one: move on as soon as autoplay has found one. */
let wantedNext: Track | null = null;

/** A radio is put in the queue this many songs at a time, with more added as this few are left. */
const RADIO_BATCH = 20;
const RADIO_AHEAD = 4;
const RADIO_RETRY_MS = 30_000;
/** The songs of the radio still to be queued, and which list they belong to. */
let radio: { list: number; rest: Track[] } | null = null;
let feeding = false;
let radioRetryAt = 0;

/** How far the playing song had got when last heard, to carry on from there. */
let heard: { song: Playable; position: number } | null = null;
/** The music has stopped for want of audio, and is being watched. */
let stalled: { song: Playable; stall: Stall } | null = null;
/** The player gave up on this song: pressing play must load it again. */
let broken: Playable | null = null;
const retries = new WeakMap<Playable, number>();
let retrying = false;
let retryTimer: ReturnType<typeof setInterval> | null = null;
const RETRY_LOOK_MS = 2000;

/** The sweeper being played, if one is. */
let sweeperAudio: SweeperAudio | null = null;
const songs = createSongCounter();
/** The songs still to come are out of the native player, so the playing one ends without moving on. */
let held = false;
/** This close to the end of a song with a sweeper to follow, the native player is stopped from moving on. */
const HOLD_WITHIN_SEC = 3;

const loopFor = (repeat: RepeatMode) => (repeat === 'one' ? 'single' : repeat === 'all' ? 'all' : 'none');

// ---- Where to play from ----------------------------------------------------------------------------

interface CachedLink {
  url: string;
  expiresAt: number | null;
  quality: string;
}
const links = new Map<string, CachedLink>();

/** The file on the phone to play an item from, if there is one: its download, or its preloaded copy. */
const fileFor = (item: Playable) => localUriFor(item) ?? preloadedUri(item.id, useSettingsStore.getState().streamQuality);

/**
 * Where to play an item from: its file on the phone, a direct link it already carries, or a stream link from
 * the backend (reused while it has at least `margin` ms left). Rejects when no link can be had.
 */
export async function resolveSource(item: Playable, margin = REFRESH_AHEAD_MS): Promise<ExpoAudioSource> {
  const local = fileFor(item);
  if (local) return { uri: local };
  if (item.streamUrl) return { uri: item.streamUrl };

  const quality = useSettingsStore.getState().streamQuality;
  const cached = links.get(item.id);
  if (cached && cached.quality === quality && (cached.expiresAt === null || cached.expiresAt - Date.now() > margin)) {
    return { uri: cached.url };
  }
  const link = await blacApi.getPlayback(item.id, quality);
  links.set(item.id, { ...link, quality });
  return { uri: link.url };
}

const resolveOrNull = (item: Playable) => resolveSource(item).catch(() => null);

/**
 * A source for a song that is already in the queue. If a new link cannot be had (no connection), the one it has is
 * kept for as long as it works, so changing the queue never throws songs out of it.
 */
function sourceToKeep(item: Playable, margin: number): Promise<ExpoAudioSource | null> {
  return resolveSource(item, margin).catch(() => {
    const link = links.get(item.id);
    return link && (link.expiresAt === null || link.expiresAt > Date.now()) ? { uri: link.url } : null;
  });
}

/** True when the link for `item` has run out, or is about to. */
function linkIsStale(item: Playable, margin: number): boolean {
  if (fileFor(item) || item.streamUrl) return false;
  const link = links.get(item.id);
  return !link || (link.expiresAt !== null && link.expiresAt - Date.now() < margin);
}

function cannotPlay() {
  haptics.error();
  Alert.alert("Can't play this right now", 'Check your connection and try again.');
}

// ---- Native playlist -------------------------------------------------------------------------------

function metadataFor(item: Playable) {
  return item.kind === 'track'
    ? // The biggest cover there is: the system also shows it large, on the lock screen and on a TV over AirPlay.
      { title: item.title, artist: artistLine(item), albumTitle: item.albumTitle ?? undefined, artworkUrl: item.artworkLargeUrl ?? item.artworkUrl ?? undefined }
    : { title: item.title, artist: item.podcastTitle, albumTitle: item.podcastTitle, artworkUrl: item.artworkUrl ?? undefined };
}

function activateLockScreen(item: Playable) {
  // Not a live stream: the lock screen shows the progress bar and lets people drag it.
  playlist?.setActiveForLockScreen(true, metadataFor(item), { showNextTrack: true, showPreviousTrack: true, isLiveStream: false });
}

/**
 * Where the native player is in the current song, or `null` while it is not showing that song: another queue is still
 * loading, or it has moved on and the app has not caught up.
 */
export function playerPosition(): { positionSec: number; playing: boolean } | null {
  const { active, index } = useMusicStore.getState();
  if (!active || !playlist || switching || playlist.currentIndex !== index || playlist.trackCount <= index) return null;
  return { positionSec: playlist.currentTime, playing: playlist.playing };
}

/** The player has moved on to the song at `index`. */
function arrivedAt(index: number) {
  const state = useMusicStore.getState();
  if (!state.active || index === state.index) return;
  const left = state.queue[state.index];
  const hadCounted = !!left && songs.hasCounted(left);
  const justFinished = songs.left();
  countIf(justFinished);
  const forward = index > state.index;
  state.set({ index, waiting: stillWaiting(state.queue, index, state.waiting) });
  if (forward && left) movedOn(left, hadCounted || justFinished);
  const item = state.queue[index];
  if (item) playlist?.updateLockScreenMetadata(metadataFor(item));
  if (reloadIfFileGone()) return;
  // A sweeper that is due comes first, also when the move was made outside the app (the lock screen, say). The app's
  // own buttons have paused the player already, so if the sweeper cannot be played the song is started again here.
  if (!state.sweeper && !pausedHere && sweeperGoesBefore(item)) {
    void getPlaylist().seekTo(0);
    if (!startSweeper()) getPlaylist().play();
  }
  void refreshStaleUpcoming();
}

/**
 * A preloaded file can be cleared away (to save space, or by the phone) while the native player still points at it,
 * which matters only if that song is played again. The queue is then loaded afresh.
 */
function reloadIfFileGone(): boolean {
  const { active, queue, index, repeat } = useMusicStore.getState();
  const item = active ? queue[index] : undefined;
  const uri = item ? nativeUri.get(item) : undefined;
  if (!uri || !isPreloadFile(uri) || fileIsThere(uri)) return false;
  load(queue, index, repeat, 0, !pausedHere, true);
  return true;
}

/** True once the playing song has what it needs, so saving the next one will not slow it down. */
function roomToPreload(): boolean {
  const player = getPlaylist();
  const { duration, currentTime } = player;
  if (!(duration > 0)) return false;
  const left = duration - currentTime;
  const { queue, index } = useMusicStore.getState();
  if (nativeUri.get(queue[index])?.startsWith('file:') || left <= NEARLY_OVER_SEC) return true;
  const loaded = loadedUpTo(player);
  if (loaded === null) return currentTime >= PLAYED_ENOUGH_SEC;
  return loaded >= duration - 1 || loaded - currentTime >= AHEAD_ENOUGH_SEC;
}

/** While a song plays: gets the next one saved on the phone, then has the native player use that file. */
function preloadNext() {
  const { active, queue, index, repeat } = useMusicStore.getState();
  const next = active ? queue[index + 1] : undefined;
  // Podcast episodes are too long to save ahead; a downloaded song is on the phone already.
  const tooLong = queue.length - index - 1 > LONGEST_TAIL_TO_PRELOAD;
  if (!next || tooLong || repeat === 'one' || next.kind !== 'track' || next.preview || next.streamUrl || localUriFor(next)) {
    cancelPreload();
    return;
  }
  const quality = useSettingsStore.getState().streamQuality;
  const file = preloadedUri(next.id, quality);
  if (!file) {
    if (roomToPreload()) startPreload(next.id, quality, async () => await streamLink(next), new Set([queue[index].id, next.id]));
    return;
  }
  if (nativeUri.get(next) === file || catchUp()) return;
  const player = getPlaylist();
  if (player.duration > 0 && player.duration - player.currentTime < TOO_LATE_TO_SWAP_SEC) return;
  matchUpcoming(index + 1);
}

/** A link to a song that will last long enough to fetch the whole file. */
async function streamLink(item: Playable): Promise<string> {
  const source = (await resolveSource(item, 60_000)) as { uri: string };
  return source.uri;
}

/** How much of the playing song has arrived on the phone, from 0 to 1. A song played from a file is all there. */
export function loadedFraction(): number {
  const { active, queue, index } = useMusicStore.getState();
  if (!active || !playlist || !(playlist.duration > 0)) return 0;
  if (nativeUri.get(queue[index])?.startsWith('file:')) return 1;
  const loaded = loadedUpTo(playlist);
  return loaded === null ? 0 : Math.max(0, Math.min(1, loaded / playlist.duration));
}

/**
 * The native player can move to the next song a moment before its event gets here. Called before changing the queue,
 * so a change is never worked out around the wrong song. True if the app had to catch up.
 */
function catchUp(): boolean {
  const { active, queue, index } = useMusicStore.getState();
  const player = getPlaylist();
  if (!active || player.trackCount !== queue.length || player.currentIndex === index) return false;
  arrivedAt(player.currentIndex);
  return true;
}

/** Waits until no queue is being loaded into the native player. */
async function loadSettled() {
  let latest: Promise<void>;
  do {
    latest = loading;
    await latest.catch(() => {});
  } while (latest !== loading);
}

function addToNative(item: Playable, source: ExpoAudioSource) {
  nativeUri.set(item, (source as { uri?: string }).uri ?? '');
  getPlaylist().add(source);
}

/**
 * Makes the native playlist hold `items` (played from `sources`; one without a source is left out) from position
 * `from` on, in place of what was there. `from` must be after the playing song, which is then not interrupted.
 */
function setNativeTail(from: number, items: Playable[], sources: (ExpoAudioSource | null)[]) {
  const player = getPlaylist();
  for (let i = player.trackCount - 1; i >= from; i--) player.remove(i);
  items.forEach((item, i) => {
    const source = sources[i];
    if (source) addToNative(item, source);
  });
}

/**
 * A source for a song already in the queue, without waiting: its offline copy or the last link it had. A link that has
 * run out (or is missing) is renewed straight after, see `refreshStaleUpcoming`.
 */
function sourceAtHand(item: Playable): ExpoAudioSource {
  return { uri: fileFor(item) ?? item.streamUrl ?? links.get(item.id)?.url ?? `unlinked:${item.id}` };
}

/**
 * Brings the native player's songs to come into line with the queue, in the same moment the queue changes. If it
 * waited for links, a tap or the end of a song could meanwhile land on a different song than the one shown. Songs
 * before position `from` have not moved.
 */
function matchUpcoming(from?: number) {
  const { queue, index } = useMusicStore.getState();
  // Nothing to line up while the native player is still loading (or if it failed to).
  if (getPlaylist().trackCount <= index) return;
  const start = Math.max(index + 1, from ?? 0);
  const items = queue.slice(start);
  setNativeTail(start, items, items.map(sourceAtHand));
  void refreshStaleUpcoming();
}

// ---- The sweeper -----------------------------------------------------------------------------------

/** Only songs from the catalogue count, and only they have a sweeper before them: not podcasts or studio previews. */
const isSong = (item: Playable | undefined): item is Track => !!item && item.kind === 'track' && !item.preview;

const countIf = (earned: boolean) => {
  if (earned) useSweeperStore.getState().countSong();
};

/** True while a sweeper plays. Nothing then changes the song or the queue; a tap that tries is told why. */
function waitingForSweeper(): boolean {
  if (!useMusicStore.getState().sweeper) return false;
  haptics.error();
  showToast('Your music carries on after this');
  return true;
}

/** Whether a sweeper is to be heard before `item` starts. */
function sweeperGoesBefore(item: Playable | undefined): boolean {
  const { config, songs: counted } = useSweeperStore.getState();
  return isSong(item) && isDue(counted, config.everySongs) && nextSweeper() !== null;
}

/** Plays the sweeper that goes before `item`, if one does. `false`: the song is free to start. */
const sweeperFirst = (item: Playable) => sweeperGoesBefore(item) && startSweeper();

/**
 * Plays the sweeper while the music waits, paused at the start of the song that is to follow. `false` if it cannot be
 * played, and the song should start as usual.
 */
function startSweeper(): boolean {
  const sweeper = nextSweeper();
  if (!sweeper || sweeperAudio) return false;
  const player = getPlaylist();
  player.pause();
  pausedHere = false;
  queueEnded = false;
  songs.reset();
  const length = sweeper.durationSec;
  useMusicStore.getState().set({ sweeper: { positionSec: 0, durationSec: length }, playing: true, buffering: false });

  sweeperAudio = playSweeperAudio(sweeper.uri, sweeper.gainDb, {
    onProgress: (positionSec, durationSec, playing) => {
      const state = useMusicStore.getState();
      if (!state.sweeper) return;
      state.set({ sweeper: { positionSec, durationSec: durationSec > 0 ? durationSec : length }, playing });
    },
    onDone: () => finishSweeper(sweeper.id),
  });
  if (!sweeperAudio) {
    useMusicStore.getState().set({ sweeper: null });
    return false;
  }
  emitPlayerEvent({ type: 'status' });
  return true;
}

/** The sweeper has been heard (or could not be): the music carries on by itself. */
function finishSweeper(id: string) {
  const audio = sweeperAudio;
  sweeperAudio = null;
  useSweeperStore.getState().heard(id);
  pausedHere = false;
  useMusicStore.getState().set({ sweeper: null, playing: true, buffering: true });
  const asked = session;
  const seq = loadSeq;
  void loadSettled().then(() => {
    const { active, queue, index, repeat } = useMusicStore.getState();
    const item = active ? queue[index] : undefined;
    if (!item || asked !== session) {
      audio?.release();
      return;
    }
    // A stream link may have run out while the sweeper was paused.
    if (seq === loadSeq && linkIsStale(item, 30_000)) {
      audio?.release();
      load(queue, index, repeat, getPlaylist().currentTime);
      return;
    }
    // The music takes the lock screen back before the sweeper's player goes, so the controls never disappear.
    activateLockScreen(item);
    if (!pausedHere) getPlaylist().play();
    audio?.release();
    if (!reloadIfFileGone()) void refreshStaleUpcoming();
  });
}

function dropSweeper() {
  sweeperAudio?.release();
  sweeperAudio = null;
}

/** Puts the songs still to come back into the native player. */
function releaseHold() {
  if (!held) return;
  held = false;
  const { queue, index, repeat } = useMusicStore.getState();
  const player = getPlaylist();
  player.loop = loopFor(repeat);
  if (player.trackCount === index + 1 && queue.length > index + 1) {
    const items = queue.slice(index + 1);
    setNativeTail(index + 1, items, items.map(sourceAtHand));
  }
}

/**
 * The native player moves to the next song by itself, too fast to step in. So just before the end of a song that a
 * sweeper is to follow, the songs after it are taken out: it then ends and stops, the sweeper plays, and they go back.
 */
function holdForSweeper(positionSec: number, durationSec: number) {
  const { queue, index, repeat } = useMusicStore.getState();
  const left = durationSec - positionSec;
  const item = queue[index];
  const next = placeAfter(index, queue.length, repeat);
  const { config, songs: counted } = useSweeperStore.getState();
  const wanted =
    durationSec > 0 &&
    left <= HOLD_WITHIN_SEC &&
    next !== null &&
    isSong(item) &&
    isSong(queue[next]) &&
    // This song counts too, once it has run out.
    isDue(counted + (songs.hasCounted(item) ? 0 : 1), config.everySongs) &&
    nextSweeper() !== null;
  if (!wanted) {
    if (held && left > HOLD_WITHIN_SEC + 1) releaseHold();
    return;
  }
  const player = getPlaylist();
  if (player.currentIndex !== index || player.trackCount <= index) return;
  held = true;
  player.loop = 'none';
  for (let i = player.trackCount - 1; i > index; i--) player.remove(i);
}

/** A held song has run out: on to the next one, with the sweeper first. */
function endOfHeldSong() {
  // The song ran out, as far as the listening is concerned.
  emitPlayerEvent({ type: 'ended' });
  const player = getPlaylist();
  player.pause();
  releaseHold();
  const state = useMusicStore.getState();
  const next = placeAfter(state.index, state.queue.length, state.repeat);
  if (next === null) {
    queueEnded = true;
    state.set({ playing: false, buffering: false });
    return;
  }
  state.set({ index: next, waiting: stillWaiting(state.queue, next, state.waiting) });
  player.skipTo(next);
  const item = state.queue[next];
  if (sweeperFirst(item)) return;
  activateLockScreen(item);
  player.play();
}

// ---- Crossfade ---------------------------------------------------------------------------------------

/**
 * While two songs overlap: the native playlist is still on the first (fading out) and a second player plays the next
 * song, saved on the phone, from its start (fading in). Once the first is silent the playlist moves to the next song,
 * to the same place, and takes over from the second player at once.
 */
type Fade = {
  helper: AudioPlayer;
  from: Playable;
  next: Playable;
  nextIndex: number;
  seconds: number;
  /** When the next song was heard to start; 0 until then. */
  startedAt: number;
  createdAt: number;
  /** Where the playlist was when the fade began, and when: to notice a seek. */
  mainAt: number;
  clock: number;
  handingOver: boolean;
  timer: ReturnType<typeof setInterval>;
};
let fade: Fade | null = null;

const volumeOf = (item: Playable) => volumeForGain(item.kind === 'track' ? item.gainDb : null, useSettingsStore.getState().normalizeVolume);

/** Starts the fade into the next song when the playing one is that close to its end, if all is as it needs to be. */
function startCrossfadeIfDue(positionSec: number, durationSec: number) {
  const setting = useSettingsStore.getState().crossfadeSec;
  if (fade || !setting) return;
  const { active, queue, index, repeat, sweeper } = useMusicStore.getState();
  if (!active || sweeper || held || switching || pausedHere || repeat === 'one') return;
  const item = queue[index];
  const next = queue[index + 1];
  if (!isSong(item) || !isSong(next) || !(durationSec > 0)) return;
  // Only a song already on the phone starts at once and can be faded in.
  const uri = nativeUri.get(next);
  if (!uri?.startsWith('file:')) return;
  const player = getPlaylist();
  if (player.currentIndex !== index || player.trackCount <= index + 1) return;
  const left = durationSec - positionSec;
  const seconds = crossfadeLength(setting, left, durationSec, next.durationSec ?? 0);
  if (seconds <= 0 || left > seconds + 0.6) return;
  // A sweeper between the two songs means they do not run into each other.
  const { config, songs: counted } = useSweeperStore.getState();
  if (isDue(counted + (songs.hasCounted(item) ? 0 : 1), config.everySongs) && nextSweeper() !== null) return;
  let helper: AudioPlayer;
  try {
    helper = createAudioPlayer({ uri }, { updateInterval: 250, keepAudioSessionActive: true, allowsExternalPlayback: false });
    helper.volume = 0;
    helper.play();
  } catch {
    return;
  }
  const now = Date.now();
  fade = {
    helper,
    from: item,
    next,
    nextIndex: index + 1,
    seconds,
    startedAt: 0,
    createdAt: now,
    mainAt: positionSec,
    clock: now,
    handingOver: false,
    timer: setInterval(stepCrossfade, 100),
  };
}

function releaseHelper(helper: AudioPlayer) {
  try {
    helper.pause();
    helper.remove();
  } catch {
    // Already gone.
  }
}

/** Ends a fade that cannot go on (a pause, a skip, a seek): the song playing goes on, at its own volume. */
function abortCrossfade() {
  const f = fade;
  if (!f) return;
  clearInterval(f.timer);
  fade = null;
  releaseHelper(f.helper);
  if (playlist) playlist.volume = matchedVolume();
}

function stepCrossfade() {
  const f = fade;
  if (!f || f.handingOver) return;
  const state = useMusicStore.getState();
  const player = getPlaylist();
  const unchanged =
    state.active && !state.sweeper && !held && state.queue[state.index] === f.from && state.queue[state.index + 1] === f.next && player.currentIndex === state.index;
  if (!unchanged || !player.playing) {
    abortCrossfade();
    return;
  }
  const now = Date.now();
  if (!f.startedAt) {
    // The fade begins once the next song is really playing.
    if (f.helper.playing) {
      f.startedAt = now;
      f.mainAt = player.currentTime;
      f.clock = now;
    } else if (now - f.createdAt > 3000) abortCrossfade();
    return;
  }
  // The playing song jumped (a seek): leave it as it is.
  if (Math.abs(player.currentTime - (f.mainAt + (now - f.clock) / 1000)) > 1.5) {
    abortCrossfade();
    return;
  }
  const progress = Math.min(1, (now - f.startedAt) / (f.seconds * 1000));
  const levels = fadeLevels(progress);
  player.volume = volumeOf(f.from) * levels.out;
  f.helper.volume = volumeOf(f.next) * levels.in;
  if (progress >= 1) void finishCrossfade(f);
}

/** The first song is silent: the playlist moves to the next one, where the second player has got to, and takes over. */
async function finishCrossfade(f: Fade) {
  if (f.handingOver) return;
  f.handingOver = true;
  clearInterval(f.timer);
  const player = getPlaylist();
  try {
    player.volume = 0;
    player.skipTo(f.nextIndex);
    await player.seekTo(f.helper.currentTime + 0.12);
    if (!player.playing) player.play();
    // The playlist speaks for itself once it is heard to play; a moment's grace at most.
    for (let waited = 0; !player.playing && waited < 800; waited += 40) await new Promise((resolve) => setTimeout(resolve, 40));
    if (Math.abs(player.currentTime - f.helper.currentTime) > 0.15) await player.seekTo(f.helper.currentTime + 0.1);
  } catch {
    // Whatever came of it, the next song carries on from the playlist below.
  }
  if (fade === f) fade = null;
  player.volume = volumeOf(f.next);
  f.helper.volume = 0;
  setTimeout(() => releaseHelper(f.helper), 300);
}

// ---- Carrying on after a lost connection ------------------------------------------------------------

function clearStall() {
  stalled = null;
  if (retryTimer) clearInterval(retryTimer);
  retryTimer = null;
}

const positionOf = (song: Playable) => (heard?.song === song ? heard.position : 0);

/** Each report from the player: remembers how far the song got, and notices when it has stopped for want of audio. */
function watchForStall(song: Playable, report: Report, position: number, finished: boolean) {
  if (report.playing) {
    heard = { song, position };
    broken = null;
    retries.delete(song);
  } else if (report.error) broken = song;
  const before = stalled?.song === song ? stalled.stall : null;
  const stall = followStall(before, report, !pausedHere && !queueEnded && !finished, Date.now());
  if (!stall) {
    clearStall();
    return;
  }
  stalled = { song, stall: followConnection(stall, isOffline(useNetworkStore.getState()), false, Date.now()) };
  retryTimer ??= setInterval(() => void carryOn(), RETRY_LOOK_MS);
}

/**
 * Loads the stalled song again at the second it stopped, once there is a connection to do it with. Nothing is done if
 * the listener has paused or moved on meanwhile.
 */
async function carryOn(changed = false) {
  const waiting = stalled;
  if (!waiting || retrying) return;
  const offline = isOffline(useNetworkStore.getState());
  waiting.stall = followConnection(waiting.stall, offline, changed, Date.now());
  if (!readyToRetry(waiting.stall, offline, Date.now())) return;
  const { song } = waiting;
  const stillWanted = () => {
    const { active, queue, index, sweeper } = useMusicStore.getState();
    return stalled === waiting && active && !sweeper && !pausedHere && !switching && queue[index] === song;
  };
  if (!stillWanted()) {
    clearStall();
    return;
  }
  const tried = retries.get(song) ?? 0;
  if (tried >= MOST_TRIES) {
    clearStall();
    pausedHere = true;
    broken = song;
    useMusicStore.getState().set({ playing: false, buffering: false });
    showToast("Couldn't carry on playing. Tap play to try again.");
    return;
  }
  retrying = true;
  const old = links.get(song.id);
  try {
    // A new link first: it shows the server can be reached, and the old one may not work any more.
    links.delete(song.id);
    await resolveSource(song);
  } catch {
    if (old) links.set(song.id, old);
    waiting.stall = { ...waiting.stall, since: Date.now(), lost: false, backAt: null };
    return;
  } finally {
    retrying = false;
  }
  if (!stillWanted()) return;
  retries.set(song, tried + 1);
  const { queue, index, repeat } = useMusicStore.getState();
  useMusicStore.getState().set({ buffering: true });
  // Every song stays in the queue, even one whose link cannot be had this moment.
  load(queue, index, repeat, positionOf(song), true, false, true);
}

/** Looks again when the connection returns or changes, and when the app comes back to the front. */
function watchConnection() {
  useNetworkStore.subscribe((state, previous) => {
    const returned = isOffline(previous) && !isOffline(state);
    const changed = state.type !== previous.type && !isOffline(state);
    if (stalled && (returned || changed || isOffline(state))) void carryOn(changed);
  });
  AppState.addEventListener('change', (status) => {
    if (status === 'active') void carryOn();
  });
}

/** The volume the song now playing should have, to sound as loud as the others (1 when it can't be told). */
export function matchedVolume(): number {
  const { active, queue, index } = useMusicStore.getState();
  const item = active ? queue[index] : undefined;
  return volumeForGain(item?.kind === 'track' ? item.gainDb : null, useSettingsStore.getState().normalizeVolume);
}

/** The one playlist player, created on first use. */
export function getPlaylist(): AudioPlaylist {
  if (playlist) return playlist;
  const created = createAudioPlaylist({ updateInterval: 500, loop: 'none' });
  playlist = created;
  // So a TV chosen for AirPlay gets the sound, rather than sitting on "loading".
  keepPlaybackOnPhone(created);
  watchConnection();
  // Songs were recorded at different loudness: the volume follows the song that is playing, and the setting.
  const matchVolume = () => {
    // A crossfade sets the volumes itself.
    if (fade) return;
    created.volume = matchedVolume();
  };
  useMusicStore.subscribe((state, previous) => {
    if (state.active !== previous.active || state.queue[state.index] !== previous.queue[previous.index]) matchVolume();
  });
  useSettingsStore.subscribe((state, previous) => {
    if (state.normalizeVolume !== previous.normalizeVolume) matchVolume();
  });

  // The native side moved to another track (finished, or next/previous from the lock screen).
  created.addListener('trackChanged', ({ currentIndex }) => {
    // Events arrive a moment late: one left over from a queue that has since been replaced is ignored.
    if (created.trackCount !== useMusicStore.getState().queue.length || created.currentIndex !== currentIndex) return;
    const own = steppingBack;
    steppingBack = false;
    const now = useMusicStore.getState();
    // Previous on the lock screen or a headset goes to the song before, even well into this one. As in the app, the
    // first press starts the song again, and another soon after goes back.
    if (!own && !now.sweeper && currentIndex === now.index - 1) {
      const current = now.queue[now.index];
      const again = restarted?.song === current && Date.now() - restarted.at < PREVIOUS_AGAIN_MS;
      if (!again) {
        restarted = { song: current, at: Date.now() };
        created.skipTo(now.index);
        void created.seekTo(0);
        return;
      }
      restarted = { song: now.queue[currentIndex], at: Date.now() };
    }
    arrivedAt(currentIndex);
    emitPlayerEvent({ type: 'status' });
  });

  created.addListener('playlistStatusUpdate', (status) => {
    const state = useMusicStore.getState();
    if (!state.active) return;
    // The music waits while a sweeper plays, whatever may try to start it.
    if (state.sweeper) {
      if (status.playing) created.pause();
      return;
    }
    const item = state.queue[state.index];
    if (!switching && created.currentIndex === state.index && item) {
      countIf(songs.tick(isSong(item) ? item : null, status.playing, status.currentTime, item.durationSec ?? 0, Date.now()));
      if (status.didJustFinish) countIf(songs.finished());
      else if (status.playing) {
        holdForSweeper(status.currentTime, status.duration);
        startCrossfadeIfDue(status.currentTime, status.duration);
      }
    }
    if (status.didJustFinish && held) {
      endOfHeldSong();
      return;
    }
    if (status.playing) {
      pausedHere = false;
      queueEnded = false;
    } else if (status.didJustFinish) {
      queueEnded = true;
    }
    if (!switching && created.currentIndex === state.index && item) {
      // Android names an error when the connection fails it; iPhone just waits.
      const error = !!(status as { error?: unknown }).error;
      watchForStall(item, { playing: status.playing, buffering: status.isBuffering, error, loaded: loadedUpTo(created) ?? 0 }, status.currentTime, status.didJustFinish);
    }
    // "Buffering" is waiting for audio. The phone also says so after the last song, and can while paused.
    const buffering = (status.isBuffering || stalled !== null) && !status.playing && !pausedHere && !queueEnded;
    if (state.playing !== status.playing || state.buffering !== buffering) {
      state.set({ playing: status.playing, buffering });
    }
    emitPlayerEvent({ type: 'status' });
    // Told once, and only for the end of the whole queue.
    if (status.didJustFinish && state.index >= state.queue.length - 1) emitPlayerEvent({ type: 'ended' });
    if (status.playing) preloadNext();
    if (status.playing || status.didJustFinish) void feedRadio();
    // More is looked for once the last song is well under way, not the moment it starts.
    if ((status.playing || status.didJustFinish) && autoplayDue(status.currentTime, status.duration, status.didJustFinish)) void keepGoing();
  });

  return created;
}

/**
 * Replaces the native playlist with `items`, positioned on `startIndex` (and `positionSec` into it), then
 * plays. Links are fetched first. Items that cannot be linked are dropped from the queue; if the starting
 * item itself cannot be linked, nothing plays.
 */
async function startQueue(items: Playable[], startIndex: number, repeat: RepeatMode, positionSec = 0, autoplay = true, fresh = false, keepAll = false) {
  const seq = ++loadSeq;
  clearStall();
  broken = null;
  switching = true;
  held = false;
  pausedHere = !autoplay;
  queueEnded = false;
  const player = getPlaylist();
  player.pause();
  player.clear();

  const sources = await Promise.all(items.map((item) => (keepAll ? resolveOrNull(item).then((found) => found ?? sourceAtHand(item)) : resolveOrNull(item))));
  if (seq !== loadSeq) return; // a newer queue (or stop) took over while links were being fetched

  const sourceOf = new Map(items.map((item, i) => [item, sources[i]]));
  // While the links were being fetched, a song may have been removed, the order changed, or another song tapped:
  // the player is filled from the queue as it is now.
  const now = useMusicStore.getState();
  const startItem = now.queue[now.index];
  if (!startItem || sourceOf.get(startItem) === null) {
    now.set({ playing: false, buffering: false });
    cannotPlay();
    return;
  }

  const queue = now.queue.filter((x) => sourceOf.get(x) !== null);
  const index = queue.indexOf(startItem);
  if (queue.length !== now.queue.length) {
    now.set({ queue, originalQueue: now.originalQueue.filter((x) => sourceOf.get(x) !== null), index });
  }

  queue.forEach((item) => addToNative(item, sourceOf.get(item) ?? sourceAtHand(item)));
  player.loop = loopFor(repeat);
  if (index > 0) player.skipTo(index);
  // The saved position belongs to the song that was asked for.
  if (positionSec > 0 && startItem === items[startIndex]) await player.seekTo(positionSec);
  if (seq !== loadSeq) return;
  switching = false;
  // A sweeper still playing keeps the lock screen, and starts the music when it is done.
  if (!useMusicStore.getState().sweeper && !(autoplay && fresh && sweeperFirst(startItem))) {
    activateLockScreen(startItem);
    if (autoplay) player.play();
    else useMusicStore.getState().set({ playing: false, buffering: false });
  }

  // The queue may have changed again while the player moved to the saved position.
  const latest = useMusicStore.getState().queue;
  if (latest !== queue && (latest.length !== queue.length || latest.some((x, i) => x !== queue[i]))) matchUpcoming();
}

function load(...args: Parameters<typeof startQueue>) {
  loading = startQueue(...args);
}

/**
 * Starts playing `items` from `startIndex`. With `shuffle`, the chosen item plays first and the rest
 * follow in random order. Songs still in the queue stay: they play after the chosen item.
 */
export function playQueue(items: Playable[], startIndex = 0, options: { shuffle?: boolean; source?: PlaybackSource; positionSec?: number } = {}) {
  if (items.length === 0 || waitingForSweeper()) return;
  emitPlayerEvent({ type: 'leaving', reason: 'replaced' });
  listSeq++;
  skips.reset();
  switching = true;
  const state = useMusicStore.getState();
  const shuffle = options.shuffle ?? state.shuffle;
  haptics.medium();

  const original = items.slice();
  // With shuffle on, the chosen item plays first and the rest follow in random order.
  const list = shuffle ? [original[startIndex], ...shuffled(original.filter((_, i) => i !== startIndex))] : original;
  const index = shuffle ? 0 : startIndex;

  const queued = state.active ? queuedAhead(state.queue, state.index, state.waiting) : [];
  // Choosing a queued song from a list plays it now, so it gives up its place in the queue.
  const chosen = queued.findIndex((x) => x.id === original[startIndex].id);
  if (chosen >= 0) queued.splice(chosen, 1);
  const ordered = withQueued(list, index, queued);

  state.set({
    queue: ordered,
    originalQueue: original,
    waiting: new Set(queued),
    autoplay: new Map(),
    findingMore: false,
    index,
    shuffle,
    active: true,
    playing: true,
    buffering: true,
    source: options.source ?? null,
  });
  load(ordered, index, state.repeat, options.positionSec ?? 0, true, true);
}

/**
 * Plays a mix: the reference song, then the songs chosen from it. If the reference is the song playing now, it carries
 * on uninterrupted and the mix follows it. Queued songs stay next either way.
 */
export function playMix(reference: Track, tracks: Track[]) {
  if (waitingForSweeper()) return;
  const source: PlaybackSource = { type: 'mix', id: reference.id, name: reference.title };
  catchUp();
  const state = useMusicStore.getState();
  const current = state.active ? state.queue[state.index] : undefined;
  if (!current || current.id !== reference.id) {
    playQueue([reference, ...tracks], 0, { shuffle: false, source });
    return;
  }
  const queued = queuedAhead(state.queue, state.index, state.waiting);
  const rest = tracks.filter((t) => t.id !== current.id);
  haptics.medium();
  listSeq++;
  skips.reset();
  state.set({
    queue: [...state.queue.slice(0, state.index + 1), ...queued, ...rest],
    originalQueue: [current, ...rest],
    waiting: new Set(queued),
    autoplay: new Map(),
    shuffle: false,
    source,
  });
  matchUpcoming();
}

/**
 * Plays `songs` in a random order as one long radio. `false` if the player could not take it (a sweeper is playing).
 */
export function playRadio(songs: Track[], source: PlaybackSource): boolean {
  const order = shuffled(songs);
  const before = listSeq;
  playQueue(order.slice(0, RADIO_BATCH), 0, { shuffle: false, source });
  if (listSeq === before) return false;
  radio = { list: listSeq, rest: order.slice(RADIO_BATCH) };
  return true;
}

/** The radio's songs still waiting, if the queue playing is that radio. */
const radioWaiting = () => (radio && radio.list === listSeq ? radio.rest.length : 0);

/** Adds the radio's next songs to the end of the queue as it runs low. */
async function feedRadio() {
  const current = radio;
  const { active, queue, index } = useMusicStore.getState();
  if (!active || !current || radioWaiting() === 0 || feeding || queue.length - index > RADIO_AHEAD || Date.now() < radioRetryAt) return;
  feeding = true;
  const asked = session;
  try {
    const batch = current.rest.slice(0, RADIO_BATCH).map((t) => ({ ...t }));
    const sources = await Promise.all(batch.map(resolveOrNull));
    await loadSettled();
    if (asked !== session || radio !== current || current.list !== listSeq) return;
    catchUp();
    const found = batch.filter((_, i) => sources[i] !== null);
    // Without a connection they stay waiting, for another try shortly.
    if (found.length === 0) {
      radioRetryAt = Date.now() + RADIO_RETRY_MS;
      return;
    }
    current.rest = current.rest.slice(batch.length);
    const state = useMusicStore.getState();
    const ended = queueEnded;
    state.set({ queue: [...state.queue, ...found], originalQueue: [...state.originalQueue, ...found] });
    if (ended) {
      const now = useMusicStore.getState();
      state.set({ index: now.index + 1, playing: true, buffering: true });
      load(now.queue, now.index + 1, now.repeat, 0, true, true);
    } else if (getPlaylist().trackCount === state.queue.length) {
      batch.forEach((entry, i) => {
        const source = sources[i];
        if (source) addToNative(entry, source);
      });
    }
  } finally {
    feeding = false;
  }
}

/** The song to choose more from, when the one playing is the last in the queue and nothing else would follow it. */
function lastSong(): Track | null {
  const { active, queue, index, repeat } = useMusicStore.getState();
  // A radio with songs still waiting is not at its end.
  const item = active && repeat === 'off' && index === queue.length - 1 && radioWaiting() === 0 ? queue[index] : undefined;
  return item && item.kind === 'track' && !item.preview ? item : null;
}

/** Next on the last song, before autoplay has looked: look now, and move on when there is something to move to. */
function skipIntoAutoplay() {
  const reference = lastSong();
  if (!reference || !useSettingsStore.getState().autoplay) return;
  wantedNext = reference;
  if (useMusicStore.getState().findingMore) return;
  autoplayAsked.delete(reference);
  autoplayRetryAt = 0;
  showToast('Finding more songs like this…');
  void keepGoing();
}

/**
 * Autoplay: when the last song of the queue is playing, adds songs chosen from it, so the music carries on. They go at
 * the end, which never touches the playing song. If it has already finished by the time they arrive, they start.
 */
async function keepGoing() {
  const reference = lastSong();
  if (!reference || !useSettingsStore.getState().autoplay || autoplayAsked.has(reference) || Date.now() < autoplayRetryAt) return;
  autoplayAsked.add(reference);
  const asked = session;
  const stillLast = () => asked === session && lastSong() === reference;
  useMusicStore.getState().set({ findingMore: true });
  try {
    const mix = await fetchMix(reference, 'autoplay', useMusicStore.getState().queue.map((x) => x.id));
    // Copies of their own, so they are told apart from the same songs elsewhere.
    const entries = mix.tracks.map((t) => ({ ...t }));
    const sources = await Promise.all(entries.map(resolveOrNull));
    await loadSettled();
    catchUp();
    // The listener may have added songs or started something else meanwhile.
    if (!stillLast()) {
      autoplayAsked.delete(reference);
      if (wantedNext === reference) wantedNext = null;
      return;
    }
    const found = entries.filter((_, i) => sources[i] !== null);
    if (found.length === 0) return;
    rememberMix({ reference, tracks: found });
    const state = useMusicStore.getState();
    const ended = queueEnded;
    const autoplay = new Map(state.autoplay);
    found.forEach((entry) => autoplay.set(entry, reference));
    state.set({ queue: [...state.queue, ...found], originalQueue: [...state.originalQueue, ...found], autoplay });
    showToast(`Autoplay: songs like “${reference.title}” are up next`);
    const wanted = wantedNext === reference;
    if (wanted) wantedNext = null;
    if (ended) {
      const { queue, index, repeat } = useMusicStore.getState();
      state.set({ index: index + 1, playing: true, buffering: true });
      load(queue, index + 1, repeat, 0, true, true);
    } else if (getPlaylist().trackCount === state.queue.length) {
      entries.forEach((entry, i) => {
        const source = sources[i];
        if (source) addToNative(entry, source);
      });
      if (wanted) nextTrack();
    }
  } catch {
    autoplayAsked.delete(reference);
    autoplayRetryAt = Date.now() + AUTOPLAY_RETRY_MS;
  } finally {
    if (wantedNext === reference) {
      wantedNext = null;
      showToast('No more songs like this to play right now');
    }
    if (asked === session) useMusicStore.getState().set({ findingMore: false });
  }
}

/** A song of a mix, or one autoplay added: not one the listener picked or queued. */
function chosenByApp(entry: Playable): entry is Track {
  const { autoplay, source, originalQueue } = useMusicStore.getState();
  return isSong(entry) && (autoplay.has(entry) || (source?.type === 'mix' && entry.id !== source.id && originalQueue.includes(entry)));
}

/** The listener moved forward from `entry`. If they keep passing over what the app chose, it chooses again. */
function movedOn(entry: Playable, stayed: boolean) {
  if (!chosenByApp(entry)) return;
  const again = skips.movedOn(entry, stayed);
  if (!again) return;
  const { autoplay, source, originalQueue } = useMusicStore.getState();
  const mixOf = source?.type === 'mix' ? originalQueue.find((x): x is Track => isSong(x) && x.id === source.id) : undefined;
  // Based on a song they did stay with; with none, on what the passed-over songs were chosen from.
  void chooseAgain(again.stayedWith ?? autoplay.get(entry) ?? mixOf ?? entry);
}

/**
 * Swaps the app's songs still to come for a new mix based on `basis`, without touching the playing song. If none can
 * be had, the queue stays as it is.
 */
async function chooseAgain(basis: Track) {
  const toReplace = () => {
    const { active, queue, index, repeat, waiting } = useMusicStore.getState();
    // With repeat on, the listener wants this list again. With nothing to replace, autoplay carries on at the end.
    if (!active || repeat !== 'off') return new Set<Playable>();
    return new Set(queue.slice(index + 1).filter((x) => !waiting.has(x) && chosenByApp(x)));
  };
  if (choosingAgain || toReplace().size === 0) return;
  choosingAgain = true;
  const asked = session;
  const list = listSeq;
  const stillWanted = () => asked === session && list === listSeq;
  try {
    const mix = await fetchMix(basis, 'autoplay', useMusicStore.getState().queue.map((x) => x.id));
    // Copies of their own, so they are told apart from the same songs elsewhere.
    const entries = mix.tracks.map((t) => ({ ...t }));
    const sources = await Promise.all(entries.map(resolveOrNull));
    await loadSettled();
    if (!stillWanted()) return;
    catchUp();
    const old = toReplace();
    const found = entries.filter((_, i) => sources[i] !== null);
    if (old.size === 0 || found.length === 0) return;
    rememberMix({ reference: basis, tracks: found });
    const state = useMusicStore.getState();
    const autoplay = new Map(state.autoplay);
    old.forEach((entry) => autoplay.delete(entry));
    found.forEach((entry) => autoplay.set(entry, basis));
    state.set({
      queue: swapUpcoming(state.queue, state.index, (entry) => old.has(entry), found),
      originalQueue: [...state.originalQueue.filter((entry) => !old.has(entry)), ...found],
      autoplay,
    });
    matchUpcoming();
    showToast(`New mix: songs like “${basis.title}” are up next`);
  } catch {
    // No connection: what is queued still plays.
  } finally {
    choosingAgain = false;
  }
}

export function toggleMusicPlayback() {
  const player = getPlaylist();
  const { active, playing, buffering, queue, index, repeat } = useMusicStore.getState();
  if (!active) return;
  haptics.light();
  if (sweeperAudio) {
    if (playing) pauseMusic();
    else {
      pausedHere = false;
      useMusicStore.getState().set({ playing: true });
      sweeperAudio.play();
    }
    return;
  }
  // While a song is still loading, the button pauses it, as it would once it plays.
  if (playing || buffering) {
    pauseMusic();
    return;
  }
  pausedHere = false;
  // After the last song the native player holds nothing: play it again from the start.
  if (queueEnded) {
    useMusicStore.getState().set({ playing: true, buffering: true });
    load(queue, index, repeat, 0, true, true);
    return;
  }
  // A stream link that expired while paused would fail on resume: fetch a new one and carry on from here.
  const current = queue[index];
  if (current && linkIsStale(current, 30_000)) {
    useMusicStore.getState().set({ playing: true, buffering: true });
    load(queue, index, repeat, player.currentTime);
    return;
  }
  // The player gave up on this song (the connection failed it): it is loaded again, from where it got to.
  if (current && broken === current) {
    retries.delete(current);
    useMusicStore.getState().set({ playing: true, buffering: true });
    load(queue, index, repeat, positionOf(current), true, false, true);
    return;
  }
  // A song moved to while paused has not started yet: a sweeper that is due still comes first.
  if (player.currentTime < 1 && sweeperFirst(current)) return;
  player.play();
}

export function pauseMusic() {
  pausedHere = true;
  clearStall();
  playlist?.pause();
  sweeperAudio?.pause();
  const state = useMusicStore.getState();
  if (state.active) state.set({ playing: false, buffering: false });
}

export function nextTrack() {
  const state = useMusicStore.getState();
  if (!state.active || state.queue.length === 0 || waitingForSweeper()) return;
  haptics.light();
  const atEnd = state.index >= state.queue.length - 1;
  if (atEnd && state.repeat !== 'all') {
    skipIntoAutoplay();
    return;
  }
  emitPlayerEvent({ type: 'leaving', reason: 'next' });
  releaseHold();
  pauseForSweeper(state.queue[atEnd ? 0 : state.index + 1]);
  getPlaylist().next();
}

/**
 * Before the app moves to another song: if a sweeper goes before it, the player is paused first, so that none of the
 * song is heard early. The sweeper itself starts once the player has moved (see `arrivedAt`).
 */
function pauseForSweeper(target: Playable | undefined) {
  if (!pausedHere && sweeperGoesBefore(target)) getPlaylist().pause();
}

/** The Previous button: the first tap goes to the start of the song, another soon after to the song before. */
export function previousTrack() {
  const state = useMusicStore.getState();
  if (!state.active || waitingForSweeper()) return;
  const current = state.queue[state.index];
  const again = restarted?.song === current && Date.now() - restarted.at < PREVIOUS_AGAIN_MS;
  if (!again || state.index === 0) {
    haptics.light();
    restarted = { song: current, at: Date.now() };
    void getPlaylist().seekTo(0);
    return;
  }
  skipToPrevious();
  // Tapping on goes further back.
  restarted = { song: state.queue[state.index - 1], at: Date.now() };
}

/** Straight to the song before, as a swipe of the artwork does. On the first song, to its start. */
export function skipToPrevious() {
  const state = useMusicStore.getState();
  if (!state.active || waitingForSweeper()) return;
  haptics.light();
  const player = getPlaylist();
  if (state.index === 0) {
    void player.seekTo(0);
    return;
  }
  emitPlayerEvent({ type: 'leaving', reason: 'previous' });
  releaseHold();
  pauseForSweeper(state.queue[state.index - 1]);
  steppingBack = true;
  player.previous();
}

export function seekMusic(seconds: number) {
  if (waitingForSweeper()) return;
  void getPlaylist().seekTo(Math.max(0, seconds));
}

export function skipBy(deltaSec: number) {
  if (waitingForSweeper()) return;
  const player = getPlaylist();
  void player.seekTo(Math.max(0, Math.min(player.duration || Infinity, player.currentTime + deltaSec)));
}

/**
 * Jumps to an item that is already in the queue. Jumping to a queued song skips the ones queued before it; jumping to
 * any other song takes the queued songs along, so they still play next.
 */
export function playQueueIndex(index: number) {
  if (waitingForSweeper()) return;
  releaseHold();
  catchUp();
  const state = useMusicStore.getState();
  if (!state.active || index < 0 || index >= state.queue.length) return;
  if (index !== state.index) emitPlayerEvent({ type: 'leaving', reason: index < state.index ? 'previous' : 'jump' });
  const target = state.queue[index];
  const passed = index > state.index ? state.queue[state.index] : undefined;
  const stayed = !!passed && songs.hasCounted(passed);
  const moving = index === state.index || state.waiting.has(target) ? [] : queuedAhead(state.queue, state.index, state.waiting);
  const player = getPlaylist();
  const another = index !== state.index;
  // Moving a playing playlist would start the song at once, before a sweeper that goes ahead of it.
  if (another && sweeperGoesBefore(target)) player.pause();

  if (moving.length === 0) {
    state.set({ index, waiting: stillWaiting(state.queue, index, state.waiting) });
    player.skipTo(index);
  } else {
    const { queue, at } = jumpKeepingQueued(state.queue, state.index, index, state.waiting);
    // The queued songs are all still to come, so taking them out interrupts nothing. They go back behind the new song.
    for (let i = state.queue.length - 1; i > state.index; i--) if (state.waiting.has(state.queue[i])) player.remove(i);
    state.set({ queue, index: at });
    player.skipTo(at);
  }
  if (moving.length > 0) matchUpcoming();
  pausedHere = false;
  queueEnded = false;
  if (!(another && sweeperFirst(target))) {
    activateLockScreen(target);
    player.play();
  }
  reloadIfFileGone();
  if (passed) movedOn(passed, stayed);
}

/**
 * Loads the songs still to come into the native player again, as the queue now lists them. The current and played
 * songs stay, so the playing one is never interrupted. Items that cannot be linked are dropped.
 */
async function replaceUpcoming() {
  const seq = ++upcomingSeq;
  for (;;) {
    await loadSettled();
    const before = useMusicStore.getState();
    if (!before.active) return;
    const upcoming = before.queue.slice(before.index + 1);
    const sources = await Promise.all(upcoming.map((item) => sourceToKeep(item, REFRESH_AHEAD_MS)));
    if (seq !== upcomingSeq) return; // replaced by a newer change

    // If the queue or the song changed while the links were being fetched, work it out again.
    if (catchUp()) continue;
    const state = useMusicStore.getState();
    if (!state.active) return;
    if (state.queue !== before.queue || state.index !== before.index) continue;

    if (sources.some((s) => s === null)) {
      state.set({ queue: [...state.queue.slice(0, state.index + 1), ...upcoming.filter((_, i) => sources[i] !== null)] });
    }
    // Nothing to do if the native player never got this far (its queue failed to load).
    if (getPlaylist().trackCount > state.index) setNativeTail(state.index + 1, upcoming, sources);
    return;
  }
}

/** Renews the links of upcoming items that are about to expire (for example in a long listening session). */
async function refreshStaleUpcoming() {
  const { active, queue, index } = useMusicStore.getState();
  if (!active) return;
  if (queue.slice(index + 1).some((item) => linkIsStale(item, REFRESH_AHEAD_MS))) await replaceUpcoming();
}

export function toggleShuffle() {
  if (waitingForSweeper()) return;
  catchUp();
  const state = useMusicStore.getState();
  const shuffle = !state.shuffle;
  haptics.select();
  if (!state.active) {
    state.set({ shuffle });
    return;
  }
  const queue = shuffle
    ? shuffleUpcoming(state.queue, state.index, state.waiting)
    : restoreUpcoming(state.queue, state.index, state.originalQueue, state.waiting);
  state.set({ shuffle, queue });
  matchUpcoming();
}

export function cycleRepeat() {
  if (waitingForSweeper()) return;
  const state = useMusicStore.getState();
  const repeat = nextRepeatMode(state.repeat);
  haptics.select();
  state.set({ repeat });
  if (playlist) playlist.loop = loopFor(repeat);
}

/**
 * Adds `item` to the queue. It plays after the current song, ahead of the rest of the album or playlist, and songs
 * added this way play in the order they were added. With nothing playing, it starts straight away.
 */
export function addToQueue(item: Playable) {
  if (waitingForSweeper()) return;
  if (!useMusicStore.getState().active) {
    playQueue([item]);
    return;
  }
  haptics.light();
  const asked = session;
  // Fetch the link now. The songs still go in one at a time, in the order asked, however long each link takes.
  const link = resolveSource(item);
  link.catch(() => {});
  additions = additions
    .then(() => putInQueue(item, link, asked))
    .catch(() => {
      if (asked === session) cannotPlay();
    });
}

async function putInQueue(item: Playable, link: Promise<ExpoAudioSource>, asked: number) {
  const source = await link;
  for (;;) {
    await loadSettled();
    const before = useMusicStore.getState();
    if (asked !== session || !before.active) return;
    const at = queueSlot(before.queue, before.index, before.waiting);
    const after = before.queue.slice(at);
    // These are in the player already: any link that still works will do.
    const sources = await Promise.all(after.map((x) => sourceToKeep(x, 0)));
    if (asked !== session) return;

    if (catchUp()) continue;
    const state = useMusicStore.getState();
    if (!state.active) return;
    if (state.queue !== before.queue || state.index !== before.index) continue;

    // A copy of its own, so this entry is told apart from the same song elsewhere in the queue.
    const entry: Playable = { ...item };
    state.set({
      queue: [...state.queue.slice(0, at), entry, ...after.filter((_, i) => sources[i] !== null)],
      waiting: new Set(state.waiting).add(entry),
    });
    if (getPlaylist().trackCount >= at) setNativeTail(at, [entry, ...after], [source, ...sources]);
    showToast('Added to queue');
    return;
  }
}

/**
 * Moves an upcoming song to follow `after` (or to play next, when `after` is `null` or has played since), as one of the
 * queued songs or as one of the rest. The playing song is never interrupted.
 */
export function moveInQueue(entry: Playable, after: Playable | null, queued: boolean) {
  if (waitingForSweeper()) return;
  catchUp();
  const state = useMusicStore.getState();
  if (!state.active) return;
  const queue = moveUpcoming(state.queue, state.index, entry, after);
  if (!queue) return;
  const waiting = new Set(state.waiting);
  if (queued) waiting.add(entry);
  else waiting.delete(entry);
  // A queued song is not part of the list being played. With shuffle off, the list follows the order set here; with
  // shuffle on, it keeps its own order.
  let originalQueue = state.originalQueue;
  if (queued) originalQueue = originalQueue.filter((x) => x !== entry);
  else if (!state.shuffle || !originalQueue.includes(entry)) originalQueue = placeInList(originalQueue, queue, entry);

  const from = state.queue.indexOf(entry, state.index + 1);
  const to = queue.indexOf(entry, state.index + 1);
  state.set({ queue, waiting, originalQueue });
  if (from !== to) matchUpcoming(Math.min(from, to));
}

/** Removes an upcoming item from the queue. The current and earlier items cannot be removed this way. */
export function removeFromQueue(index: number) {
  if (!waitingForSweeper()) takeOut(index);
}

function takeOut(index: number) {
  catchUp();
  const state = useMusicStore.getState();
  if (!state.active || index <= state.index || index >= state.queue.length) return;
  const removed = state.queue[index];
  const waiting = new Set(state.waiting);
  // A queued song is not part of the list being played, so the list keeps its own copy of that song.
  const wasQueued = waiting.delete(removed);
  state.set({
    queue: state.queue.filter((_, i) => i !== index),
    originalQueue: wasQueued ? state.originalQueue : state.originalQueue.filter((x) => x !== removed),
    waiting,
  });
  getPlaylist().remove(index);
}

/**
 * Takes songs that are no longer on Blac out of the player. If the one loaded now is among them, playback stops.
 * Songs still to come are removed without a break. Removing one already played makes the native player start the
 * current song over, so in that case the queue is loaded again at the same second, still paused if it was paused.
 */
export function dropFromPlayer(ids: ReadonlySet<string>): 'stopped' | 'removed' | null {
  // Their stream links and preloaded files must not be used again.
  ids.forEach((id) => links.delete(id));
  clearPreloads(ids);
  const state = useMusicStore.getState();
  if (!state.active || !state.queue.some((item) => ids.has(item.id))) return null;
  const current = state.queue[state.index];
  if (!current || ids.has(current.id)) {
    emitPlayerEvent({ type: 'leaving', reason: 'removed' });
    stopMusic({ told: true });
    return 'stopped';
  }
  if (state.queue.slice(0, state.index).some((item) => ids.has(item.id))) {
    const queue = state.queue.filter((item) => !ids.has(item.id));
    const index = queue.indexOf(current);
    const position = getPlaylist().currentTime;
    const wasPlaying = state.playing;
    upcomingSeq++;
    state.set({ queue, originalQueue: state.originalQueue.filter((item) => !ids.has(item.id)), index });
    load(queue, index, state.repeat, position, wasPlaying);
    return 'removed';
  }
  // From the end, so the positions still to be removed do not move.
  for (let i = state.queue.length - 1; i > state.index; i--) {
    if (ids.has(useMusicStore.getState().queue[i].id)) takeOut(i);
  }
  return 'removed';
}

/** Stops playback, clears the queue and the lock screen. `told` when the reason has been given already. */
export function stopMusic({ told = false }: { told?: boolean } = {}) {
  if (!told) emitPlayerEvent({ type: 'leaving', reason: 'stopped' });
  switching = false;
  loadSeq++;
  upcomingSeq++;
  session++;
  autoplayAsked = new WeakSet();
  autoplayRetryAt = 0;
  radio = null;
  clearStall();
  heard = null;
  broken = null;
  clearPreloads();
  // A sweeper cut short is still due.
  dropSweeper();
  songs.reset();
  skips.reset();
  held = false;
  const state = useMusicStore.getState();
  if (!playlist || !state.active) {
    state.reset();
    return;
  }
  playlist.pause();
  playlist.clear();
  playlist.clearLockScreenControls();
  state.reset();
}

