import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDownToLine, ChevronRight, Heart, History, ListMusic, Plus, type LucideIcon } from 'lucide-react-native';
import { useMyPlaylists } from '@/api/blac/queries';
import { Artwork } from '@/components/Artwork';
import { FavouriteArtistsGrid } from '@/components/FavouriteArtistsGrid';
import { collectionPage, countOf, useSaved, type LibrarySection } from '@/components/libraryLists';
import { PlaylistFormSheet } from '@/components/PlaylistForm';
import { TabScreen } from '@/components/TabScreen';
import { Text } from '@/components/Text';
import { useDownloadStore } from '@/store/downloadStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useHistoryStore } from '@/store/historyStore';
import { refreshMusic, usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { topInset } from '@/utils/platform';

/** The width of a row's stack of three covers. */
const STACK = 62 + 2 * 26;

/** What a row's little stack of pictures is made of. */
interface Cover {
  id: string;
  artworkUrl: string | null;
}

/** A row for one of the lists, with no card around it: its first covers stacked, its name and how many it holds. */
function ListRow({ title, Icon, covers: all, detail, onPress }: { title: string; /** Shown while there are no covers. */ Icon: LucideIcon; covers: Cover[]; detail: string; onPress: () => void }) {
  const { colors } = useTheme();
  const covers = all.slice(0, 3);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      style={({ pressed }) => ({ height: 88, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
    >
      {/* The same room on every row, so their names line up */}
      <View style={{ width: STACK, height: 72, justifyContent: 'center' }}>
        {covers.length > 0 ? (
          covers.map((t, i) => (
            <View
              key={t.id}
              style={{
                position: 'absolute',
                left: i * 26,
                top: 5,
                zIndex: 3 - i,
                borderRadius: 9,
                shadowColor: '#000',
                shadowOpacity: 0.3,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 3 },
                opacity: 1 - i * 0.12,
              }}
            >
              <Artwork id={t.id} logoUrl={t.artworkUrl} size={62 - i * 6} />
            </View>
          ))
        ) : (
          <View style={{ width: 62, height: 62, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={34} color={colors.text} strokeWidth={1.8} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="title" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" color="textSecondary" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <ChevronRight size={20} color={colors.textTertiary} />
    </Pressable>
  );
}

/** The line between two rows, from where the covers start to the edge of the text. */
function Separation() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, marginHorizontal: 20, backgroundColor: colors.borderStrong }} />;
}

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const refreshControl = usePullToRefresh(refreshMusic);
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const myPlaylists = useMyPlaylists();
  const favouriteIds = useFavouritesStore((s) => s.ids);
  const favourites = useSaved(favouriteIds).items;
  // Recently played is saved as ids, newest first.
  const historyKey = useHistoryStore((s) => s.entries.map((e) => e.itemId).join(','));
  const recentIds = useMemo(() => (historyKey ? historyKey.split(',') : []), [historyKey]);
  const recent = useSaved(recentIds).items;
  const downloads = useDownloadStore((s) => s.items);
  // Newest first, as the Downloads page lists them.
  const saved = useMemo(
    () => Object.values(downloads).filter((d) => d.state === 'done').sort((a, b) => b.addedAt - a.addedAt).map((d) => d.item),
    [downloads],
  );
  const playlistCount = myPlaylists.data?.length ?? 0;

  const pick = (next: LibrarySection) => {
    haptics.select();
    router.push(collectionPage(next));
  };

  return (
    <TabScreen>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: topInset(insets.top) + 12, paddingBottom: 28, gap: 16 }}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      >
        {/* Title, with a round button to make a new playlist */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
          <Text variant="display" accessibilityRole="header">
            Library
          </Text>
          <Pressable
            onPress={() => {
              haptics.select();
              setCreating(true);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="New playlist"
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 })}
          >
            <Plus size={22} color={colors.text} />
          </Pressable>
        </View>

        <View>
          <ListRow title="Likes" Icon={Heart} covers={favourites} detail={countOf(favouriteIds.length, favourites)} onPress={() => pick('favourites')} />
          <Separation />
          <ListRow title="Recently played" Icon={History} covers={recent} detail={countOf(recentIds.length, recent)} onPress={() => pick('recent')} />
          <Separation />
          <ListRow
            title="Playlists"
            Icon={ListMusic}
            covers={(myPlaylists.data ?? []).map((p) => ({ id: p.id, artworkUrl: p.artworkUrl ?? p.artworkUrls[0] ?? null }))}
            detail={`${playlistCount} ${playlistCount === 1 ? 'playlist' : 'playlists'}`}
            onPress={() => pick('playlists')}
          />
          <Separation />
          <ListRow title="Downloads" Icon={ArrowDownToLine} covers={saved} detail={`${saved.length} saved`} onPress={() => pick('downloads')} />
        </View>
        <FavouriteArtistsGrid />
      </ScrollView>
      <PlaylistFormSheet
        visible={creating}
        onClose={() => setCreating(false)}
        onDone={(created) => router.push({ pathname: '/playlist/[id]', params: { id: created.id } })}
      />
    </TabScreen>
  );
}
