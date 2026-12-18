import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Alert } from '@/utils/alert';
import Animated from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DetailSkeleton } from '@/components/DetailSkeleton';
import { LoadingShelf, TrackRowsSkeleton } from '@/components/Skeleton';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { blacApi, USES_BACKEND } from '@/api/blac';
import { musicKeys, useArtist, useArtistAlbums, useArtistTracks, useRelatedArtists } from '@/api/blac/queries';
import { queryClient } from '@/api/queryClient';
import type { Album, Artist, Track } from '@/domain/types';
import { useArtistStore } from '@/store/artistStore';
import { showToast } from '@/store/toastStore';
import { haptics } from '@/utils/haptics';
import { startArtistRadio } from '@/audio/music/artistRadio';
import { playQueue } from '@/audio/music/musicEngine';
import { MenuGroup, MenuRow } from '@/components/Menu';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Card';
import { DetailHero, HeroCover, HeroMeta, useHeroCoverSize, useHeroScroll } from '@/components/DetailHero';
import { AlbumShelf, ArtistShelf } from '@/components/MusicShelf';
import { ShareLinkButton } from '@/components/CollectionActions';
import { FavouriteArtistButton } from '@/components/FavouriteArtistButton';
import { Bell, BellOff, Disc3, Radio, UserCheck, UserPlus } from 'lucide-react-native';
import { ReportLink } from '@/components/Report';
import { setArtistMuted, useMutedArtists } from '@/api/blac/mutes';
import { ActionButton, DetailActions, useSecondaryButton } from '@/components/DetailActions';
import { LatestRelease } from '@/components/LatestRelease';
import { ScreenState } from '@/components/ScreenState';
import { Text } from '@/components/Text';
import { TrackRow } from '@/components/TrackRow';
import { useTrackMenu } from '@/components/TrackActionSheet';
import { TabScreen } from '@/components/TabScreen';
import { useTheme } from '@/theme';
import { formatCount } from '@/utils/format';

const POPULAR_SHOWN = 5;

/**
 * The most popular releases first. A current server ranks each release as a whole. An older one lists them newest
 * first, so there a release takes the place of its most saved song and the others follow, newest first.
 */
function byPopularity(albums: Album[] | undefined, popular: Track[]) {
  if (albums?.[0]?.rankedByPopularity) return albums;
  const rank = (a: Album) => {
    const place = popular.findIndex((t) => t.releaseId === a.id);
    return place < 0 ? popular.length : place;
  };
  return albums ? [...albums].sort((a, b) => rank(a) - rank(b)) : albums;
}

/** Follow / Following. The change shows at once; if the server refuses, it goes back and says so. */
function FollowButton({ artist }: { artist: Artist }) {
  const button = useSecondaryButton();
  const key = musicKeys.artist(artist.id);
  const following = artist.following === true;

  const toggle = async () => {
    const next = !following;
    const change = (a: Artist | null | undefined, on: boolean) =>
      a ? { ...a, following: on, followerCount: Math.max(0, (a.followerCount ?? 0) + (on ? 1 : -1)) } : a;
    haptics.select();
    queryClient.setQueryData<Artist | null>(key, (a) => change(a, next));
    try {
      await blacApi.setFollowing(artist.id, next);
      // Home's New releases shows only followed artists.
      void queryClient.invalidateQueries({ queryKey: musicKeys.followedReleases });
    } catch (e) {
      queryClient.setQueryData<Artist | null>(key, (a) => change(a, !next));
      haptics.error();
      Alert.alert(next ? "Couldn't follow" : "Couldn't unfollow", e instanceof Error ? e.message : 'Try again.');
    }
  };

  const Icon = following ? UserCheck : UserPlus;
  return (
    <ActionButton
      label={following ? 'Following' : 'Follow'}
      hint={following ? `Following ${artist.name}. Tap to unfollow` : `Follow ${artist.name}`}
      active={following}
      onPress={() => void toggle()}
      icon={<Icon size={18} color={following ? button.accent : button.ink} />}
    />
  );
}

/** An artist's page: picture, name, follow, favourite and play buttons, popular songs, albums and a short bio. */
export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useHeroScroll();
  const artist = useArtist(id);
  const popular = useArtistTracks(id);
  const albums = useArtistAlbums(id);
  const related = useRelatedArtists(id);
  const cover = useHeroCoverSize(260);
  const [showAll, setShowAll] = useState(false);
  const ownArtistId = useArtistStore((s) => s.profile?.id);
  const menu = useTrackMenu();
  const router = useRouter();
  const button = useSecondaryButton();
  const [tuning, setTuning] = useState(false);
  const mutes = useMutedArtists();

  if (artist.isPending) {
    return <DetailSkeleton label="Loading artist" round coverMax={260} numbered shelf />;
  }
  const data = artist.data;
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenState
          kind="error"
          title="Couldn't open this artist"
          message="They may have been removed, or you may be offline."
          actionLabel="Try again"
          onAction={() => void artist.refetch()}
        />
      </View>
    );
  }

  const tuneIn = () => {
    if (tuning) return;
    haptics.select();
    setTuning(true);
    showToast(`Tuning in to ${data.name}…`);
    void startArtistRadio(data).finally(() => setTuning(false));
  };

  const tracks = popular.data ?? [];
  const visible = showAll ? tracks : tracks.slice(0, POPULAR_SHOWN);
  const stats = [
    data.followerCount !== undefined ? `${formatCount(data.followerCount)} ${data.followerCount === 1 ? 'follower' : 'followers'}` : null,
    data.releaseCount !== undefined ? `${data.releaseCount} ${data.releaseCount === 1 ? 'release' : 'releases'}` : null,
  ].filter(Boolean);

  return (
    <TabScreen>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ backgroundColor: colors.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40, gap: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <DetailHero scrollY={scrollY} name={data.name} coverSize={cover} artwork={{ id: data.id, logoUrl: data.avatarUrl }}>
          <HeroCover size={cover} round>
            <Avatar url={data.avatarLargeUrl ?? data.avatarUrl} name={data.name} size={cover} />
          </HeroCover>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%', marginTop: 6 }}>
            <Text variant="display" numberOfLines={2} style={{ fontSize: 30, lineHeight: 36, textAlign: 'center', flexShrink: 1 }}>
              {data.name}
            </Text>
            {data.verification === 'verified' ? <VerifiedBadge size={24} /> : null}
          </View>
          {stats.length > 0 ? <HeroMeta>{stats.join(' · ')}</HeroMeta> : null}
        </DetailHero>

        <DetailActions
          items={tracks}
          source={{ type: 'artist', id: data.id, name: data.name }}
          actions={[
            data.id !== ownArtistId && <FollowButton key="follow" artist={data} />,
            USES_BACKEND && data.id !== ownArtistId && <FavouriteArtistButton key={`favourite-${data.id}`} artist={data} />,
            <ActionButton key="radio" label="Artist radio" hint={`Start ${data.name} radio`} icon={<Radio size={18} color={button.ink} />} onPress={tuneIn} />,
            <ShareLinkButton key="share" label={`Share ${data.name}`} message={`Listen to ${data.name} on Blac`} path={`/artist/${data.id}`} />,
          ]}
        />

        {tracks.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text variant="title" style={{ paddingHorizontal: 20 }}>
              Popular
            </Text>
            <View>
              {visible.map((track, i) => (
                <TrackRow key={track.id} item={track} index={i + 1} onPress={() => playQueue(tracks, i, { source: { type: 'artist', id: data.id, name: data.name } })} onMore={() => menu.open(track)} separator={i < visible.length - 1} />
              ))}
            </View>
            {tracks.length > POPULAR_SHOWN ? (
              <Pressable onPress={() => setShowAll((v) => !v)} accessibilityRole="button" style={{ paddingHorizontal: 20, paddingVertical: 6 }}>
                <Text variant="bodyStrong" color="accent">
                  {showAll ? 'Show less' : `Show all ${tracks.length}`}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : popular.isLoading ? (
          <TrackRowsSkeleton count={4} />
        ) : null}

        {albums.isLoading ? <LoadingShelf /> : null}
        <LatestRelease albums={albums.data} />

        {/* The whole catalogue: to listen to as a radio, or to look through by date */}
        <MenuGroup>
          <MenuRow
            icon={tuning ? <ActivityIndicator size="small" color={colors.accent} /> : <Radio size={20} color={colors.accent} />}
            label="Artist radio"
            value={tuning ? 'Tuning in…' : 'Everything, shuffled'}
            disabled={tuning}
            onPress={tuneIn}
          />
          <MenuRow
            icon={<Disc3 size={20} color={colors.text} />}
            label="Discography"
            value={data.releaseCount !== undefined ? `${data.releaseCount} ${data.releaseCount === 1 ? 'release' : 'releases'}` : undefined}
            opens
            onPress={() => {
              haptics.select();
              router.push({ pathname: '/discography/[id]', params: { id: data.id } });
            }}
          />
          {data.following && USES_BACKEND ? (
            <MenuRow
              icon={mutes.data?.has(data.id) ? <BellOff size={20} color={colors.text} /> : <Bell size={20} color={colors.text} />}
              label="New-music alerts"
              value={mutes.data?.has(data.id) ? 'Off' : 'On'}
              onPress={() => {
                haptics.select();
                const mute = !mutes.data?.has(data.id);
                setArtistMuted(data.id, mute).catch(() => {
                  haptics.error();
                  Alert.alert("Couldn't change that", 'Check your connection and try again.');
                });
              }}
            />
          ) : null}
        </MenuGroup>

        <AlbumShelf title="Popular releases" albums={byPopularity(albums.data, tracks)} more={{ list: 'artist-releases', ref: data.id }} />

        {related.isLoading ? <LoadingShelf round /> : <ArtistShelf title="Fans also like" artists={related.data} more={{ list: 'related-artists', ref: data.id }} />}

        {data.bio ? (
          <View style={{ gap: 12, paddingHorizontal: 20 }}>
            <Text variant="title">About</Text>
            <Card style={{ padding: 16 }}>
              <Text variant="body" color="textSecondary">
                {data.bio}
              </Text>
            </Card>
          </View>
        ) : null}
        {data.id !== ownArtistId ? <ReportLink targetType="artist" targetId={data.id} what="this artist" /> : null}
      </Animated.ScrollView>
      {menu.sheet}
    </TabScreen>
  );
}
