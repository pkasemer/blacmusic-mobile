import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, Disc3, ListEnd, ListPlus, UserRound } from 'lucide-react-native';
import { useAlbum, useArtistTracks, useRelatedAlbums, useTrack } from '@/api/blac/queries';
import { useTrackCredits } from '@/api/blac/credits';
import { DetailSkeleton } from '@/components/DetailSkeleton';
import { LoadingShelf, TrackRowsSkeleton } from '@/components/Skeleton';
import { AlbumShelf } from '@/components/MusicShelf';
import { CreditsSection } from '@/components/CreditsSection';
import { addToQueue, playQueue } from '@/audio/music/musicEngine';
import { formatTime } from '@/audio/music/queue';
import { Artwork } from '@/components/Artwork';
import { Card } from '@/components/Card';
import { DownloadAllButton, ShareLinkButton } from '@/components/CollectionActions';
import { Chip } from '@/components/Chip';
import { DetailHero, HeroCover, HeroMeta, HeroTitle, useHeroCoverSize, useHeroScroll } from '@/components/DetailHero';
import { FavouriteButton } from '@/components/FavouriteButton';
import { ActionButton, DetailActions, useSecondaryButton } from '@/components/DetailActions';
import { AddToPlaylistSheet } from '@/components/PlaylistSheets';
import { ScreenState } from '@/components/ScreenState';
import { SongArtists } from '@/components/SongArtists';
import { SongArtistsSheet } from '@/components/SongArtistsSheet';
import { Text } from '@/components/Text';
import { TrackRow } from '@/components/TrackRow';
import { useTrackMenu } from '@/components/TrackActionSheet';
import { TabScreen } from '@/components/TabScreen';
import { artistLine, artistsOf } from '@/domain/artists';
import { useTheme } from '@/theme';
import { formatDate } from '@/utils/format';

function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 16,
        paddingVertical: 13,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <Text variant="body" color="textSecondary">
        {label}
      </Text>
      <Text variant="body" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

function LinkRow({ icon, label, detail, onPress, last }: { icon: React.ReactNode; label: string; detail: string; onPress: () => void; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${detail}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 13,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text variant="caption" color="textSecondary">
          {label}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

/** A song's page: cover, who made it, a big Play button, its facts, links to the album and artist, and more from the artist. */
export default function TrackScreen() {
  const button = useSecondaryButton();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useHeroScroll();
  const router = useRouter();
  const query = useTrack(id);
  const track = query.data;
  const more = useArtistTracks(track?.artistId ?? '');
  // Releases like the one this song is from.
  const release = useAlbum(track?.releaseId ?? '').data?.album;
  const related = useRelatedAlbums(release);
  const cover = useHeroCoverSize();
  const [adding, setAdding] = useState(false);
  const credits = useTrackCredits(id);
  const menu = useTrackMenu();
  const [showingArtists, setShowingArtists] = useState(false);

  if (query.isPending) {
    return <DetailSkeleton label="Loading song" />;
  }
  if (!track) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenState
          kind="error"
          title="Couldn't open this song"
          message="It may have been removed, or you may be offline."
          actionLabel="Try again"
          onAction={() => void query.refetch()}
        />
      </View>
    );
  }

  const others = (more.data ?? []).filter((t) => t.id !== track.id);
  const released = formatDate(track.releaseDate);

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
        <DetailHero scrollY={scrollY} name={track.title} coverSize={cover} artwork={{ id: track.id, logoUrl: track.artworkUrl }}>
          <HeroCover size={cover}>
            <Artwork id={track.id} logoUrl={track.artworkLargeUrl ?? track.artworkUrl} size={cover} />
          </HeroCover>
          <HeroTitle>{track.title}</HeroTitle>
          {artistsOf(track).some((x) => x.id) ? (
            <Pressable onPress={() => setShowingArtists(true)} accessibilityRole="button" accessibilityLabel={`${artistLine(track)}. Show artists`} hitSlop={8} style={{ maxWidth: '100%', paddingHorizontal: 24 }}>
              <SongArtists item={track} variant="body" color="accent" style={{ justifyContent: 'center' }} textStyle={{ fontWeight: '600' }} />
            </Pressable>
          ) : (
            <SongArtists item={track} variant="body" color="textSecondary" style={{ justifyContent: 'center' }} />
          )}
          <HeroMeta>{[track.albumTitle, track.genre, formatTime(track.durationSec)].filter(Boolean).join(' · ')}</HeroMeta>
          {track.explicit ? <Chip label="Explicit" glass /> : null}
        </DetailHero>

        <DetailActions
          // The song alone: what follows comes from autoplay, which mixes artists. The artist's own songs are listed below.
          items={[track]}
          source={{ type: 'song', id: track.id, name: track.title }}
          currentId={track.id}
          // Like sits beside Play; the rest are in More.
          actions={[
            <FavouriteButton key="like" itemId={track.id} variant="pill" />,
            <DownloadAllButton key="download" tracks={[track]} what="song" />,
            // An unpublished song (an artist's own preview) cannot be shared, queued or added to a playlist.
            !track.preview && (
              <ShareLinkButton key="share" label={`Share ${track.title}`} message={`Listen to "${track.title}" by ${artistLine(track)} on Blac`} path={`/track/${track.id}`} />
            ),
            !track.preview && <ActionButton key="queue" label="Add to queue" icon={<ListEnd size={18} color={button.ink} />} onPress={() => addToQueue(track)} />,
            !track.preview && <ActionButton key="playlist" label="Add to playlist" icon={<ListPlus size={18} color={button.ink} />} onPress={() => setAdding(true)} />,
          ]}
        />

        <View style={{ gap: 12, paddingHorizontal: 20 }}>
          <Text variant="title">Details</Text>
          <Card style={{ paddingHorizontal: 16 }}>
            {track.releaseId ? (
              <LinkRow
                icon={<Disc3 size={20} color={colors.accent} />}
                label="Album"
                detail={track.albumTitle ?? 'View album'}
                onPress={() => router.push({ pathname: '/album/[id]', params: { id: track.releaseId as string } })}
              />
            ) : null}
            {artistsOf(track).some((x) => x.id) ? (
              <LinkRow
                icon={<UserRound size={20} color={colors.accent} />}
                label={artistsOf(track).length > 1 ? 'Artists' : 'Artist'}
                detail={artistLine(track)}
                onPress={() => setShowingArtists(true)}
              />
            ) : null}
            <InfoRow label="Length" value={formatTime(track.durationSec)} last={!track.genre && !released} />
            {track.genre ? <InfoRow label="Genre" value={track.genre} last={!released} /> : null}
            {released ? <InfoRow label="Released" value={released} last /> : null}
          </Card>
        </View>

        <CreditsSection credits={credits.data} />

        {more.isLoading ? <TrackRowsSkeleton count={3} /> : null}
        {others.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text variant="title" style={{ paddingHorizontal: 20 }}>
              More from {track.artistName}
            </Text>
            <View>
              {others.slice(0, 5).map((t, i, list) => (
                <TrackRow key={t.id} item={t} onPress={() => playQueue(others, i, { source: { type: 'artist', id: track.artistId, name: track.artistName } })} onMore={() => menu.open(t)} separator={i < list.length - 1} />
              ))}
            </View>
          </View>
        ) : null}

        {related.isLoading ? <LoadingShelf /> : release ? <AlbumShelf title="Related releases" albums={related.data} more={{ list: 'related-albums', ref: release.id }} /> : null}
      </Animated.ScrollView>
      <AddToPlaylistSheet track={adding ? track : null} onClose={() => setAdding(false)} />
      {menu.sheet}
      <SongArtistsSheet track={showingArtists ? (track ?? null) : null} onClose={() => setShowingArtists(false)} onOpen={(artistId) => router.push({ pathname: '/artist/[id]', params: { id: artistId } })} />
    </TabScreen>
  );
}
