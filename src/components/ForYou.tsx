/**
 * The personal part of Home: "Your sound", mixes started from songs the listener lately enjoyed, and the artists they
 * return to. Each part stays away until there is enough to show.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { blacApi } from '@/api/blac';
import { musicKeys, usePlayables, usePlaylist } from '@/api/blac/queries';
import { fetchMix, mixKey } from '@/audio/music/mixData';
import { playQueue } from '@/audio/music/musicEngine';
import { latestReleases, mixSeeds, seedTracks, SMALLEST_MIX, yourArtists } from '@/domain/forYou';
import type { Album, Track } from '@/domain/types';
import { useAuthStore } from '@/store/authStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useListeningStore } from '@/store/listeningStore';
import { useTasteStore } from '@/store/tasteStore';
import { useYourSoundStore } from '@/store/yourSoundStore';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Artwork } from './Artwork';
import { AlbumShelf, ArtistShelf } from './MusicShelf';
import { PlayButton } from './PlayButton';
import { PlaylistCover } from './PlaylistCover';
import { Text } from './Text';
import { useTrackMenu } from './TrackActionSheet';
import { TrackRow } from './TrackRow';

const FIVE_MINUTES = 5 * 60 * 1000;
const ART = 88;
const SIDE = 12;
const SONGS_LISTED = 4;
const ARTISTS_SHOWN = 6;

/** The first answer with anything in it, so Home does not rearrange itself with every song heard. */
function useFirstFound<T>(live: T[]): T[] {
  const [kept, setKept] = useState(live);
  if (kept.length === 0 && live.length > 0) setKept(live);
  return kept.length > 0 ? kept : live;
}

/** Songs the signed-in listener has left out of their taste profile. */
function useExcluded() {
  const userId = useAuthStore((s) => s.user?.id);
  const choices = useTasteStore((s) => (userId ? s.byUser[userId] : undefined));
  return useMemo(() => (trackId: string) => choices?.[trackId]?.excluded === true, [choices]);
}

interface CardProps {
  label: string;
  title: string;
  caption: string;
  art: ReactNode;
  /** The heading opens the page of what the card holds. */
  onPress: () => void;
  /** Everything the card plays, and where its listed songs start in it. */
  songs: Track[];
  from?: number;
  /** Plays `songs`, starting with the one at `index`. */
  play: (index: number) => void;
}

/** A card: a cover, what it is and a button that plays it, then its first songs, each of which plays from there. */
function PickCard({ label, title, caption, art, onPress, songs, from = 0, play }: CardProps) {
  const { colors } = useTheme();
  const menu = useTrackMenu();
  const listed = songs.slice(from, from + SONGS_LISTED);
  return (
    <View style={{ marginHorizontal: 20, paddingBottom: 4, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
      <Pressable
        onPress={() => {
          haptics.select();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${title}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: SIDE, opacity: pressed ? 0.7 : 1 })}
      >
        {art}
        <View style={{ flex: 1, gap: 3 }}>
          <Text variant="label" color="textSecondary">
            {label}
          </Text>
          <Text variant="headline" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {caption}
          </Text>
        </View>
        <PlayButton phase="paused" size={44} onPress={() => play(0)} />
      </Pressable>
      {listed.map((song, i) => (
        <TrackRow key={song.id} item={song} inset={SIDE} onPress={() => play(from + i)} onMore={() => menu.open(song)} separator={i < listed.length - 1} />
      ))}
      {menu.sheet}
    </View>
  );
}

/** "Your sound", the playlist made for this listener, which is topped up with new songs about once a day. */
function YourSoundCard() {
  const router = useRouter();
  const id = useYourSoundStore((s) => s.playlistId);
  const detail = usePlaylist(id ?? '').data;
  if (!id || !detail || detail.tracks.length === 0) return null;
  const { playlist, tracks } = detail;
  return (
    <PickCard
      label="Made for you"
      title={playlist.name}
      caption={`${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'} · new ones as you listen`}
      art={<PlaylistCover playlist={playlist} size={ART} />}
      onPress={() => router.push({ pathname: '/playlist/[id]', params: { id } })}
      songs={tracks}
      play={(index) => playQueue(tracks, index, { source: { type: 'playlist', id, name: playlist.name } })}
    />
  );
}

/** A mix from one song. It is the same one its page shows, and is kept for the day. */
function MixCard({ track, liked }: { track: Track; liked: boolean }) {
  const router = useRouter();
  const mix = useQuery({ queryKey: mixKey(track.id), queryFn: () => fetchMix(track, 'mix') }).data;
  if (!mix || mix.tracks.length < SMALLEST_MIX) return null;
  const tracks = [mix.reference, ...mix.tracks];
  const open = () => router.push({ pathname: '/mix/[id]', params: { id: track.id } });
  return (
    <PickCard
      label={liked ? 'Because you liked' : 'Because you played'}
      title={track.title}
      // Said as it is: a mix is songs of the same genre.
      caption={[`${tracks.length} songs`, track.genre].filter(Boolean).join(' · ')}
      art={<Artwork id={track.id} logoUrl={track.artworkUrl} size={ART} />}
      onPress={open}
      songs={tracks}
      // The first song is the one the heading names: the list shows what the mix adds to it.
      from={1}
      play={(index) => playQueue(tracks, index, { shuffle: false, source: { type: 'mix', id: track.id, name: track.title } })}
    />
  );
}

function Mixes() {
  const tastes = useListeningStore((s) => s.tastes);
  const likedIds = useFavouritesStore((s) => s.ids);
  const excluded = useExcluded();
  const seeds = useFirstFound(useMemo(() => mixSeeds(tastes, likedIds, excluded), [tastes, likedIds, excluded]));
  const found = usePlayables(useMemo(() => seeds.map((s) => s.trackId), [seeds])).data;
  const picks = useMemo(
    () => seedTracks(seeds.filter((s) => !excluded(s.trackId)), (found ?? []).filter((x): x is Track => x.kind === 'track')),
    [seeds, found, excluded],
  );
  if (picks.length === 0) return null;
  return (
    <>
      {picks.map(({ track, liked }) => (
        <MixCard key={track.id} track={track} liked={liked} />
      ))}
    </>
  );
}

/** `newReleases` are those of followed artists, shown lower down: they say who is followed, and are not repeated. */
function Artists({ newReleases }: { newReleases: Album[] }) {
  const tastes = useListeningStore((s) => s.tastes);
  const excluded = useExcluded();
  const followed = useMemo(() => [...new Set(newReleases.map((a) => a.artistId).filter(Boolean))], [newReleases]);
  const ids = useFirstFound(useMemo(() => yourArtists(tastes, followed, excluded, ARTISTS_SHOWN), [tastes, followed, excluded]));
  const artists = useQueries({
    queries: ids.map((id) => ({ queryKey: musicKeys.artist(id), queryFn: () => blacApi.getArtist(id), staleTime: FIVE_MINUTES })),
  }).flatMap((q) => (q.data ? [q.data] : []));
  const releases = useQueries({
    queries: ids.map((id) => ({ queryKey: musicKeys.artistAlbums(id), queryFn: () => blacApi.getArtistAlbums(id), staleTime: FIVE_MINUTES })),
  }).map((q) => q.data ?? []);
  if (artists.length === 0) return null;
  const names = new Map(artists.map((a) => [a.id, a.name]));
  const latest = latestReleases(releases, new Set(newReleases.map((a) => a.id))).map((a) => ({ ...a, artistName: a.artistName || (names.get(a.artistId) ?? '') }));
  return (
    <>
      <ArtistShelf title="Your artists" artists={artists} />
      <AlbumShelf title="Latest from your artists" albums={latest} />
    </>
  );
}

export function ForYou({ newReleases, withYourSound }: { newReleases: Album[]; withYourSound: boolean }) {
  return (
    <>
      {withYourSound ? <YourSoundCard /> : null}
      <Mixes />
      <Artists newReleases={newReleases} />
    </>
  );
}
