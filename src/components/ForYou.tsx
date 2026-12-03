/**
 * The personal sections of Home: "Your sound", mixes started from songs the listener lately enjoyed, and the artists
 * they return to. Each stays away until there is enough to show. Home places them among its other sections, so only
 * those with something in them are handed over.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueries } from '@tanstack/react-query';
import { artistLine } from '@/domain/artists';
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
import { AlbumShelf, ArtistShelf, ShelfHeader } from './MusicShelf';
import { PlayButton } from './PlayButton';
import { PlaylistCover } from './PlaylistCover';
import { Text } from './Text';
import { useTrackMenu } from './TrackActionSheet';
import { CARD_ROW, TrackRow } from './TrackRow';

const FIVE_MINUTES = 5 * 60 * 1000;
const SONGS_LISTED = 4;
const ARTISTS_SHOWN = 6;

export interface Section {
  key: string;
  node: ReactNode;
}

/** The first answer with anything in it, so Home does not rearrange itself with every song heard. A new `round` asks again. */
function useFirstFound<T>(live: T[], round: number): T[] {
  const [kept, setKept] = useState({ round, list: live });
  const stale = kept.round !== round || (kept.list.length === 0 && live.length > 0);
  if (stale) setKept({ round, list: live });
  return stale ? live : kept.list;
}

/** Songs the signed-in listener has left out of their taste profile. */
function useExcluded() {
  const userId = useAuthStore((s) => s.user?.id);
  const choices = useTasteStore((s) => (userId ? s.byUser[userId] : undefined));
  return useMemo(() => (trackId: string) => choices?.[trackId]?.excluded === true, [choices]);
}

interface CardProps {
  title: string;
  caption: string;
  /** A cover beside the heading. A card without one has its section's title there instead, with "More". */
  art?: ReactNode;
  /** The heading opens the page of what the card holds. */
  onPress: () => void;
  /** Everything the card plays; the first few are listed. */
  songs: Track[];
  /** Plays `songs`, starting with the one at `index`. */
  play: (index: number) => void;
}

/**
 * A card: what it is and a button that plays it, then its first songs, each of which plays from there. The heading and
 * the rows share one grid: covers on the left edge, names in one column, buttons in one at the end.
 */
function PickCard({ title, caption, art, onPress, songs, play }: CardProps) {
  const { colors } = useTheme();
  const menu = useTrackMenu();
  const listed = songs.slice(0, SONGS_LISTED);
  const open = () => {
    haptics.select();
    onPress();
  };
  return (
    <View style={{ marginHorizontal: 20, paddingBottom: 4, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: CARD_ROW.gap, padding: CARD_ROW.pad, opacity: pressed ? 0.7 : 1 })}
      >
        {art}
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="headline" numberOfLines={art ? 1 : 3} style={art ? { fontSize: 17, lineHeight: 22, fontWeight: '700' } : { fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3 }}>
            {title}
          </Text>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {caption}
          </Text>
        </View>
        {art ? null : (
          <Pressable onPress={open} hitSlop={10} accessibilityRole="button" accessibilityLabel={`More ${title}`}>
            <Text variant="bodyStrong" color="accent">
              More
            </Text>
          </Pressable>
        )}
        <PlayButton phase="paused" size={CARD_ROW.end} onPress={() => play(0)} />
      </Pressable>
      <View style={{ height: StyleSheet.hairlineWidth, marginHorizontal: CARD_ROW.pad, marginBottom: 4, backgroundColor: colors.borderStrong }} />
      {listed.map((song, i) => (
        <TrackRow key={song.id} item={song} inCard onPress={() => play(i)} onMore={() => menu.open(song)} separator={false} />
      ))}
      {menu.sheet}
    </View>
  );
}

/** A section title, with "More" opening the card's own page, and the card below. */
function Titled({ title, onMore, children }: { title: string; onMore: () => void; children: ReactNode }) {
  return (
    <View style={{ gap: 14 }}>
      <ShelfHeader title={title} onMore={onMore} />
      {children}
    </View>
  );
}

/** "Your sound", the playlist made for this listener, which is topped up with new songs about once a day. */
function useYourSoundSection(wanted: boolean): Section[] {
  const router = useRouter();
  const id = useYourSoundStore((s) => s.playlistId);
  const detail = usePlaylist(id ?? '').data;
  if (!wanted || !id || !detail || detail.tracks.length === 0) return [];
  const { playlist, tracks } = detail;
  const open = () => router.push({ pathname: '/playlist/[id]', params: { id } });
  return [
    {
      key: 'your-sound',
      node: (
        <Titled title="Made for you" onMore={open}>
          <PickCard
            title={playlist.name}
            caption={`${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'} · new ones as you listen`}
            art={<PlaylistCover playlist={playlist} size={CARD_ROW.art} />}
            onPress={open}
            songs={tracks}
            play={(index) => playQueue(tracks, index, { source: { type: 'playlist', id, name: playlist.name } })}
          />
        </Titled>
      ),
    },
  ];
}

/** Mixes, each from one song. A mix is the same one its page shows, and is kept for the day. */
function useMixSections(round: number): Section[] {
  const router = useRouter();
  const tastes = useListeningStore((s) => s.tastes);
  const likedIds = useFavouritesStore((s) => s.ids);
  const excluded = useExcluded();
  const seeds = useFirstFound(useMemo(() => mixSeeds(tastes, likedIds, excluded), [tastes, likedIds, excluded]), round);
  const found = usePlayables(useMemo(() => seeds.map((s) => s.trackId), [seeds])).data;
  const picks = useMemo(
    () => seedTracks(seeds.filter((s) => !excluded(s.trackId)), (found ?? []).filter((x): x is Track => x.kind === 'track')),
    [seeds, found, excluded],
  );
  const mixes = useQueries({ queries: picks.map(({ track }) => ({ queryKey: mixKey(track.id), queryFn: () => fetchMix(track, 'mix') })) });
  return picks.flatMap(({ track, liked }, i) => {
    const mix = mixes[i]?.data;
    if (!mix || mix.tracks.length < SMALLEST_MIX) return [];
    const tracks = [mix.reference, ...mix.tracks];
    const open = () => router.push({ pathname: '/mix/[id]', params: { id: track.id } });
    // The song it is based on leads the list, so the card's title can say why it is here.
    const node = (
      <PickCard
        title={`Because you ${liked ? 'liked' : 'played'} ${track.title} by ${artistLine(track)}`}
        // Said as it is: a mix is songs of the same genre.
        caption={[`${tracks.length} songs`, track.genre].filter(Boolean).join(' · ')}
        onPress={open}
        songs={tracks}
        play={(index) => playQueue(tracks, index, { shuffle: false, source: { type: 'mix', id: track.id, name: track.title } })}
      />
    );
    return [{ key: `mix-${track.id}`, node }];
  });
}

/** `newReleases` are those of followed artists, shown in their own section: they say who is followed, and are not repeated. */
function useArtistSections(newReleases: Album[], round: number): Section[] {
  const tastes = useListeningStore((s) => s.tastes);
  const excluded = useExcluded();
  const followed = useMemo(() => [...new Set(newReleases.map((a) => a.artistId).filter(Boolean))], [newReleases]);
  const ids = useFirstFound(useMemo(() => yourArtists(tastes, followed, excluded, ARTISTS_SHOWN), [tastes, followed, excluded]), round);
  const artists = useQueries({
    queries: ids.map((id) => ({ queryKey: musicKeys.artist(id), queryFn: () => blacApi.getArtist(id), staleTime: FIVE_MINUTES })),
  }).flatMap((q) => (q.data ? [q.data] : []));
  const releases = useQueries({
    queries: ids.map((id) => ({ queryKey: musicKeys.artistAlbums(id), queryFn: () => blacApi.getArtistAlbums(id), staleTime: FIVE_MINUTES })),
  }).map((q) => q.data ?? []);
  if (artists.length === 0) return [];
  const names = new Map(artists.map((a) => [a.id, a.name]));
  const latest = latestReleases(releases, new Set(newReleases.map((a) => a.id))).map((a) => ({ ...a, artistName: a.artistName || (names.get(a.artistId) ?? '') }));
  const sections: Section[] = [{ key: 'your-artists', node: <ArtistShelf title="Your artists" artists={artists} /> }];
  if (latest.length > 0) sections.push({ key: 'latest-from-yours', node: <AlbumShelf title="Latest from your artists" albums={latest} /> });
  return sections;
}

/** The personal sections that have something to show. */
export function useForYou({ newReleases, withYourSound, round }: { newReleases: Album[]; withYourSound: boolean; round: number }): Section[] {
  const yourSound = useYourSoundSection(withYourSound);
  const mixes = useMixSections(round);
  const artists = useArtistSections(newReleases, round);
  return [...yourSound, ...mixes, ...artists];
}
