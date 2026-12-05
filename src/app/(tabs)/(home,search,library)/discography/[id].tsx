import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { blacApi } from '@/api/blac';
import { useArtist } from '@/api/blac/queries';
import { Artwork } from '@/components/Artwork';
import { Chip } from '@/components/Chip';
import { ScreenState } from '@/components/ScreenState';
import { TrackRowsSkeleton } from '@/components/Skeleton';
import { TabScreen } from '@/components/TabScreen';
import { Text } from '@/components/Text';
import { discography, releaseSummary, type ReleaseFilter, type ReleaseOrder } from '@/domain/discography';
import type { Album } from '@/domain/types';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

const FILTERS: { value: ReleaseFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'album', label: 'Albums' },
  { value: 'ep', label: 'EPs' },
  { value: 'single', label: 'Singles' },
];

function ReleaseRow({ album, onPress }: { album: Album; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${album.title}, ${releaseSummary(album)}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, paddingVertical: 8, paddingHorizontal: 20, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
    >
      <Artwork id={album.id} logoUrl={album.artworkUrl} size={60} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="headline" numberOfLines={2}>
          {album.title}
        </Text>
        <Text variant="caption" color="textSecondary" numberOfLines={1}>
          {releaseSummary(album)}
        </Text>
      </View>
    </Pressable>
  );
}

/** Everything an artist has released, by date: all of it, or only the albums, EPs or singles. */
export default function DiscographyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const artist = useArtist(id).data;
  const query = useQuery({ queryKey: ['music', 'discography', id], queryFn: () => blacApi.getDiscography(id), enabled: !!id, staleTime: 5 * 60 * 1000 });
  const [filter, setFilter] = useState<ReleaseFilter>('all');
  const [order, setOrder] = useState<ReleaseOrder>('newest');
  const releases = useMemo(() => query.data ?? [], [query.data]);
  const shown = useMemo(() => discography(releases, filter, order), [releases, filter, order]);
  // Only the kinds the artist has are offered.
  const filters = FILTERS.filter((f) => f.value === 'all' || releases.some((a) => a.type === f.value));

  const header = (
    <View style={{ gap: 12, paddingHorizontal: 20, paddingBottom: 8 }}>
      {artist ? (
        <Text variant="title" numberOfLines={2}>
          {artist.name}
        </Text>
      ) : null}
      {releases.length > 0 ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {filters.map((f) => (
              <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="caption" color="textSecondary">
              {shown.length} {shown.length === 1 ? 'release' : 'releases'}
            </Text>
            <Pressable
              onPress={() => {
                haptics.select();
                setOrder((o) => (o === 'newest' ? 'oldest' : 'newest'));
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Sorted ${order} first. Change`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <ArrowDownUp size={14} color={colors.accent} />
              <Text variant="caption" color="accent">
                {order === 'newest' ? 'Newest first' : 'Oldest first'}
              </Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </View>
  );

  return (
    <TabScreen>
      <Stack.Screen options={{ title: 'Discography' }} />
      <FlatList
        style={{ backgroundColor: colors.bg }}
        data={shown}
        keyExtractor={(a) => a.id}
        renderItem={({ item }) => <ReleaseRow album={item} onPress={() => router.push({ pathname: '/album/[id]', params: { id: item.id } })} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          query.isLoading ? (
            <TrackRowsSkeleton count={7} />
          ) : query.isError ? (
            <ScreenState kind="error" title="Can't load the discography" message="Check your connection and try again." actionLabel="Try again" onAction={() => void query.refetch()} />
          ) : (
            <ScreenState kind="empty" title="Nothing released yet" message="New releases will show up here." />
          )
        }
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      />
    </TabScreen>
  );
}
