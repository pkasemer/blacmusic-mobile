import { Fragment, useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Heart, History, ListMusic, Sparkles } from 'lucide-react-native';
import { artistLine, releaseLine } from '@/domain/artists';
import { playQueue } from '@/audio/music/musicEngine';
import { useAlbums, useFeaturedArtists, useFollowedReleases, useMyPlaylists, usePlayables, usePlaylistGroups, usePlaylists, usePodcasts } from '@/api/blac/queries';
import { Artwork } from '@/components/Artwork';
import { useForYou, type Section } from '@/components/ForYou';
import { scatter } from '@/domain/forYou';
import { useHomeBanner, useHomeSurface, pageForTarget } from '@/api/blac/surface';
import { HomeBanner, PinsShelf } from '@/components/HomeSurface';
import { InboxBell } from '@/components/InboxBell';
import { HomeHero, TILE_SIZE, type HomeFeatured, type HomeTile } from '@/components/HomeHero';
import { AlbumShelf, ArtistShelf, PlaylistShelf, PodcastShelf } from '@/components/MusicShelf';
import { PlaylistCover } from '@/components/PlaylistCover';
import { ScreenState } from '@/components/ScreenState';
import { YourSoundSheet } from '@/components/YourSoundSheet';
import { HomeSkeleton } from '@/components/Skeleton';
import { OfflineHome } from '@/components/offline/OfflineHome';
import { useIsOffline } from '@/network/network';
import { TabScreen } from '@/components/TabScreen';
import { Text } from '@/components/Text';
import type { Playable, Track } from '@/domain/types';
import { useHistoryStore } from '@/store/historyStore';
import { collectionPage, type LibrarySection } from '@/components/libraryLists';
import { useMusicStore } from '@/store/musicStore';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useResumeStore } from '@/store/resumeStore';
import { useYourSoundStore } from '@/store/yourSoundStore';
import { formatTime } from '@/audio/music/queue';
import { useTheme } from '@/theme';
import { topInset } from '@/utils/platform';
import { refreshMusic, usePullToRefresh } from '@/hooks/usePullToRefresh';

/** Songs in the order of `ids`. Ids that did not come back (removed, or not music) are dropped. */
function tracksInOrder(ids: string[], items: Playable[] | undefined): Track[] {
  const byId = new Map((items ?? []).map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    return item && item.kind === 'track' ? [item] : [];
  });
}

export default function HomeScreen() {
  const offline = useIsOffline();
  const insets = useSafeAreaInsets();
  // A pull also has the personal sections pick again, and move.
  const [round, setRound] = useState(0);
  const [seed, setSeed] = useState(() => Math.random());
  const refreshControl = usePullToRefresh(
    useCallback(() => {
      setRound((r) => r + 1);
      setSeed(Math.random());
      return refreshMusic();
    }, []),
  );
  const playlists = usePlaylists();
  const groups = usePlaylistGroups();
  const myPlaylists = useMyPlaylists();
  // New releases come only from artists the listener follows.
  const newReleases = useFollowedReleases();
  const podcasts = usePodcasts();
  const artists = useFeaturedArtists();
  const albums = useAlbums();
  const router = useRouter();
  const { colors } = useTheme();
  const banner = useHomeBanner();
  const surface = useHomeSurface();

  // Recently played is saved as ids; look them up to get the songs back.
  const historyKey = useHistoryStore((s) => s.entries.map((e) => e.itemId).join(','));
  const recentIds = useMemo(() => (historyKey ? historyKey.split(',') : []), [historyKey]);
  const recent = usePlayables(recentIds);

  const recentTracks = useMemo(() => tracksInOrder(recentIds, recent.data), [recentIds, recent.data]);

  // The song that was playing when the app was last used, and the second it stopped at.
  const resumeId = useResumeStore((s) => s.itemId);
  const resumePosition = useResumeStore((s) => s.positionSec);
  const resumeDuration = useResumeStore((s) => s.durationSec);
  const resumeItems = usePlayables(resumeId ? [resumeId] : []);
  const resumeTrack = useMemo(() => tracksInOrder(resumeId ? [resumeId] : [], resumeItems.data)[0], [resumeId, resumeItems.data]);
  // Something is already loaded in the player (playing or paused): the mini player is the way back to it.
  const playerLoaded = useMusicStore((s) => s.active && s.queue.length > 0);

  // Yours are listed in the Library; the recommended Playlists row leaves them out.
  const yourPlaylists = useMemo(() => myPlaylists.data ?? [], [myPlaylists.data]);
  const recommendedPlaylists = useMemo(() => {
    const mineIds = new Set(yourPlaylists.map((p) => p.id));
    return (playlists.data ?? []).filter((p) => !mineIds.has(p.id));
  }, [playlists.data, yourPlaylists]);

  // Songs from the onboarding picks, for a newcomer's first listen, saved to their account as "Your sound".
  const starter = useOnboardingStore((s) => s.starter);
  const yourSoundId = useYourSoundStore((s) => s.playlistId);

  // The big card: carry on with the last song, or (for a newcomer) their first mix or the newest release.
  const hero = surface.data?.hero;
  const featured = useMemo<HomeFeatured | undefined>(() => {
    if (playerLoaded) return undefined;
    // The team's pick comes first.
    if (hero) {
      const page = pageForTarget(hero.target.targetType, hero.target.targetId);
      const image = hero.imageUrl || hero.target.imageUrl || null;
      return {
        label: 'Featured',
        title: hero.title || hero.target.title,
        subtitle: hero.subtitle || undefined,
        art: <Artwork id={String(hero.id)} logoUrl={image} size={112} />,
        tint: { id: String(hero.id), logoUrl: image },
        onPress: () => {
          if (page) router.push(page as never);
        },
      };
    }
    const last = resumeTrack ?? recentTracks[0];
    if (last) {
      const position = resumeTrack && resumeTrack.id === last.id ? resumePosition : 0;
      const duration = last.durationSec || resumeDuration;
      const queue = [last, ...recentTracks.filter((t) => t.id !== last.id)];
      return {
        label: 'Continue listening',
        title: last.title,
        subtitle: position > 5 && duration > 0 ? `${artistLine(last)} · ${formatTime(Math.max(0, duration - position))} left` : artistLine(last),
        art: <Artwork id={last.id} logoUrl={last.artworkUrl} size={112} />,
        tint: { id: last.id, logoUrl: last.artworkUrl },
        progress: duration > 0 ? position / duration : 0,
        playLabel: position > 5 ? 'Resume' : 'Play',
        onPress: () => router.push({ pathname: '/track/[id]', params: { id: last.id } }),
        onPlay: () => playQueue(queue, 0, { source: { type: 'recent' }, positionSec: position }),
      };
    }
    const first = starter[0];
    if (first) {
      const play = () => playQueue(starter, 0, { shuffle: false });
      return {
        label: 'Made for you',
        title: 'Your sound',
        subtitle: `${starter.length} ${starter.length === 1 ? 'song' : 'songs'} from the artists and genres you chose`,
        art: <Artwork id={first.id} logoUrl={first.artworkUrl} size={112} />,
        tint: { id: first.id, logoUrl: first.artworkUrl },
        onPress: yourSoundId ? () => router.push({ pathname: '/playlist/[id]', params: { id: yourSoundId } }) : play,
        onPlay: play,
      };
    }
    const fresh = newReleases.data?.[0];
    if (fresh) {
      return {
        label: 'New release',
        title: fresh.title,
        subtitle: releaseLine(fresh),
        art: <Artwork id={fresh.id} logoUrl={fresh.artworkUrl} size={112} />,
        tint: { id: fresh.id, logoUrl: fresh.artworkUrl },
        onPress: () => router.push({ pathname: '/album/[id]', params: { id: fresh.id } }),
      };
    }
    return undefined;
  }, [hero, playerLoaded, resumeTrack, resumePosition, resumeDuration, recentTracks, starter, yourSoundId, newReleases.data, router]);

  // Quick-access tiles: "Made for you", likes, recently played and your playlists (those three open their pages), then
  // your newest playlist and what you played last. A newcomer with none of that gets the featured playlists and albums too, so the top of Home is full.
  const tiles = useMemo<HomeTile[]>(() => {
    const libraryTile = (section: LibrarySection, title: string, icon: React.ReactNode): HomeTile => ({
      key: section,
      title,
      art: <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>{icon}</View>,
      onPress: () => {
        router.push(collectionPage(section));
      },
    });
    const list: HomeTile[] = [
      libraryTile('favourites', 'Likes', <Heart size={22} color={colors.onPrimary} fill={colors.onPrimary} />),
      libraryTile('recent', 'Recently played', <History size={22} color={colors.onPrimary} strokeWidth={2.4} />),
      libraryTile('playlists', 'Your playlists', <ListMusic size={22} color={colors.onPrimary} strokeWidth={2.4} />),
    ];
    // "Your sound", unless the big card above is already it. It takes the place of a second playlist.
    const madeForYou = !!yourSoundId && featured?.label !== 'Made for you';
    if (madeForYou) {
      const sound = yourPlaylists.find((p) => p.id === yourSoundId);
      list.unshift({
        key: 'made-for-you',
        title: 'Made for you',
        art: sound ? (
          <PlaylistCover playlist={sound} size={TILE_SIZE} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
            <Sparkles size={22} color={colors.onPrimary} />
          </View>
        ),
        onPress: () => router.push({ pathname: '/playlist/[id]', params: { id: yourSoundId } }),
      });
    }
    for (const p of yourPlaylists.filter((x) => x.id !== yourSoundId).slice(0, madeForYou ? 1 : 2)) {
      list.push({
        key: `pl-${p.id}`,
        title: p.name,
        art: <PlaylistCover playlist={p} size={TILE_SIZE} />,
        onPress: () => router.push({ pathname: '/playlist/[id]', params: { id: p.id } }),
      });
    }
    recentTracks.forEach((t, i) => {
      if (list.length >= 6) return;
      list.push({
        key: `tr-${t.id}`,
        title: t.title,
        art: <Artwork id={t.id} logoUrl={t.artworkUrl} size={TILE_SIZE} />,
        onPress: () => playQueue(recentTracks, i, { source: { type: 'recent' } }),
      });
    });
    for (const p of recommendedPlaylists) {
      if (list.length >= 6) break;
      list.push({
        key: `rp-${p.id}`,
        title: p.name,
        art: <PlaylistCover playlist={p} size={TILE_SIZE} />,
        onPress: () => router.push({ pathname: '/playlist/[id]', params: { id: p.id } }),
      });
    }
    for (const a of albums.data ?? []) {
      if (list.length >= 6) break;
      list.push({
        key: `al-${a.id}`,
        title: a.title,
        art: <Artwork id={a.id} logoUrl={a.artworkUrl} size={TILE_SIZE} />,
        onPress: () => router.push({ pathname: '/album/[id]', params: { id: a.id } }),
      });
    }
    return list;
  }, [colors.primary, colors.onPrimary, router, yourPlaylists, yourSoundId, featured?.label, recentTracks, recommendedPlaylists, albums.data]);

  // Editorial groups, without the playlists the user made themselves (those are under "Your playlists").
  const groupShelves = useMemo(() => {
    const mineIds = new Set(yourPlaylists.map((p) => p.id));
    return (groups.data ?? [])
      .map((g) => ({ ...g, playlists: g.playlists.filter((p) => !mineIds.has(p.id)) }))
      .filter((g) => g.playlists.length > 0);
  }, [groups.data, yourPlaylists]);

  const loading = playlists.isPending && podcasts.isPending && artists.isPending && albums.isPending;
  const failed = playlists.isError && podcasts.isError && artists.isError && albums.isError;
  const empty =
    !loading &&
    !failed &&
    !playlists.data?.length &&
    !podcasts.data?.length &&
    !artists.data?.length &&
    !albums.data?.length;

  const retry = () => {
    void playlists.refetch();
    void groups.refetch();
    void myPlaylists.refetch();
    void newReleases.refetch();
    void podcasts.refetch();
    void artists.refetch();
    void albums.refetch();
  };

  // What we recommend to everyone: only the sections with something in them, so the personal ones can be placed between.
  const shared: Section[] = [];
  for (const [slot, pins] of Object.entries(surface.data?.pins ?? {})) {
    if (pins.length > 0) shared.push({ key: `pins-${slot}`, node: <PinsShelf slot={slot} pins={pins} /> });
  }
  if (newReleases.data?.length) shared.push({ key: 'new', node: <AlbumShelf title="New releases" albums={newReleases.data} more={{ list: 'new-releases' }} /> });
  if (artists.data?.length) shared.push({ key: 'artists', node: <ArtistShelf title="Featured artists" artists={artists.data} more={{ list: 'featured-artists' }} /> });
  if (albums.data?.length) shared.push({ key: 'albums', node: <AlbumShelf title="Featured releases" albums={albums.data} more={{ list: 'featured-albums' }} /> });
  // The themed playlists: one shelf per editorial group ("Workout", "Throwback"…), named and ordered by the backend.
  if (groupShelves.length > 0) {
    for (const g of groupShelves) shared.push({ key: `group-${g.id}`, node: <PlaylistShelf title={g.title} playlists={g.playlists} more={{ list: 'group', ref: g.id }} /> });
  } else if (recommendedPlaylists.length > 0) {
    shared.push({ key: 'playlists', node: <PlaylistShelf title="Playlists" playlists={recommendedPlaylists} more={{ list: 'playlists' }} /> });
  }
  if (podcasts.data?.length) shared.push({ key: 'podcasts', node: <PodcastShelf podcasts={podcasts.data} more={{ list: 'podcasts' }} /> });
  // Likes, recently played and your playlists are in the Library.
  const own = useForYou({ newReleases: newReleases.data ?? [], round });
  const sections = scatter(own, shared, seed);

  // With no connection, Home is what is on the phone.
  if (offline) {
    return (
      <TabScreen>
        <OfflineHome />
      </TabScreen>
    );
  }

  return (
    <TabScreen>
      <ScrollView
        // iOS adds the status-bar and tab-bar insets itself; Android needs the top inset by hand.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: topInset(insets.top) + 12, paddingBottom: 28, gap: 28 }}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      >
        <InboxBell />
        <YourSoundSheet />
        <HomeHero tiles={tiles} featured={featured} />
        {banner.data ? <HomeBanner banner={banner.data} /> : null}

        {loading ? (
          <HomeSkeleton />
        ) : failed ? (
          <ScreenState
            kind="error"
            title="Can't load music"
            message="Check your connection and try again."
            actionLabel="Retry"
            onAction={retry}
          />
        ) : empty ? (
          <ScreenState kind="empty" title="Nothing here yet" message="New songs and podcasts will show up here." />
        ) : (
          sections.map((section) => <Fragment key={section.key}>{section.node}</Fragment>)
        )}

        <Text variant="label" color="textTertiary" style={{ textAlign: 'center', marginTop: 4 }}>
          Blac
        </Text>
      </ScrollView>
    </TabScreen>
  );
}
