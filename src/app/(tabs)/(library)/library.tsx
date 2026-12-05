import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDownToLine, Heart, History, ListMusic, Play, Plus, type LucideIcon } from 'lucide-react-native';
import { useMyPlaylists } from '@/api/blac/queries';
import { playQueue } from '@/audio/music/musicEngine';
import { Artwork } from '@/components/Artwork';
import { GradientCard, GradientSurface } from '@/components/GradientCard';
import { countOf, LibrarySheet, useSaved } from '@/components/LibrarySheet';
import { PlaylistFormSheet } from '@/components/PlaylistForm';
import { TabScreen } from '@/components/TabScreen';
import { Text } from '@/components/Text';
import type { Playable } from '@/domain/types';
import { useDownloadStore } from '@/store/downloadStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useHistoryStore } from '@/store/historyStore';
import { useLibraryStore, type LibrarySection } from '@/store/libraryStore';
import { refreshMusic, usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { topInset } from '@/utils/platform';

/** A wide card for a list of songs (likes, recently played): its first covers stacked, how many, and a Play button. */
function SongsCard({
  title,
  Icon,
  items,
  detail,
  playLabel,
  onPress,
  onPlay,
}: {
  title: string;
  /** Shown while there are no covers. */
  Icon: LucideIcon;
  items: Playable[];
  detail: string;
  playLabel: string;
  onPress: () => void;
  onPlay: () => void;
}) {
  const { colors } = useTheme();
  const covers = items.slice(0, 3);
  return (
    <GradientSurface selected={false} onPress={onPress} label={`${title}, ${detail}`} style={{ height: 88, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 }}>
      <View style={{ width: covers.length > 0 ? 62 + (covers.length - 1) * 26 : 62, height: 72, justifyContent: 'center' }}>
        {covers.length > 0 ? (
          covers.map((t, i) => (
            <View
              key={t.id}
              style={{
                position: 'absolute',
                left: i * 26,
                top: 5 + i * 0,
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
          <Icon size={34} color={colors.text} strokeWidth={1.8} />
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
      {items.length > 0 ? (
        <Pressable
          onPress={() => {
            haptics.select();
            onPlay();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
          style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
        >
          <Play size={24} color={colors.text} fill={colors.text} strokeWidth={0} />
        </Pressable>
      ) : null}
    </GradientSurface>
  );
}

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const focused = useIsFocused();
  const refreshControl = usePullToRefresh(refreshMusic);
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const myPlaylists = useMyPlaylists();
  const section = useLibraryStore((s) => s.section);
  const open = useLibraryStore((s) => s.open);
  const show = useLibraryStore((s) => s.show);
  const close = useLibraryStore((s) => s.close);
  const favouriteIds = useFavouritesStore((s) => s.ids);
  const favourites = useSaved(favouriteIds).items;
  // Recently played is saved as ids, newest first.
  const historyKey = useHistoryStore((s) => s.entries.map((e) => e.itemId).join(','));
  const recentIds = useMemo(() => (historyKey ? historyKey.split(',') : []), [historyKey]);
  const recent = useSaved(recentIds).items;
  const saved = useDownloadStore((s) => Object.values(s.items).filter((d) => d.state === 'done').length);
  const playlistCount = myPlaylists.data?.length ?? 0;

  const pick = (next: LibrarySection) => {
    haptics.select();
    show(next);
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

        {/* Likes and Recently played get wide cards; Playlists and Downloads share the row under them */}
        <View style={{ gap: 10, paddingHorizontal: 16 }}>
          <SongsCard
            title="Likes"
            Icon={Heart}
            items={favourites}
            detail={countOf(favouriteIds.length, favourites)}
            playLabel="Play your likes"
            onPress={() => pick('favourites')}
            onPlay={() => playQueue(favourites, 0, { source: { type: 'favourites' } })}
          />
          <SongsCard
            title="Recently played"
            Icon={History}
            items={recent}
            detail={countOf(recentIds.length, recent)}
            playLabel="Play what you played recently"
            onPress={() => pick('recent')}
            onPlay={() => playQueue(recent, 0, { source: { type: 'recent' } })}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <GradientCard
              Icon={ListMusic}
              title="Playlists"
              subtitle={`${playlistCount} ${playlistCount === 1 ? 'playlist' : 'playlists'}`}
              selected={false}
              onPress={() => pick('playlists')}
            />
            <GradientCard Icon={ArrowDownToLine} title="Downloads" subtitle={`${saved} saved`} selected={false} onPress={() => pick('downloads')} />
          </View>
        </View>
      </ScrollView>
      {/* Only over the Library itself: Home and Settings ask for a list while they are still in front. */}
      <LibrarySheet section={section} visible={open && focused} onClose={close} />
      <PlaylistFormSheet
        visible={creating}
        onClose={() => setCreating(false)}
        onDone={(created) => router.push({ pathname: '/playlist/[id]', params: { id: created.id } })}
      />
    </TabScreen>
  );
}
