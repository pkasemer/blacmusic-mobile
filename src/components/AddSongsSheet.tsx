/**
 * Adding songs to one of your playlists from the playlist itself: search, and tap + beside a song. Before anything is
 * typed, the songs you played lately are offered. The sheet stays open, so several can be added in one go.
 */
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { Check, Plus, Search, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { blacApi } from '@/api/blac';
import { refreshPlaylistQueries } from '@/api/blac/playlistCache';
import { usePlayables, useTrackSearch } from '@/api/blac/queries';
import type { Playlist, Track } from '@/domain/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { recordPlaylistAdd } from '@/stats/signals';
import { useHistoryStore } from '@/store/historyStore';
import { useTheme } from '@/theme';
import { fontStyle } from '@/theme/fonts';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';
import { TrackRow } from './TrackRow';

const RECENT = 15;

/** The songs played lately, newest first. */
function useRecentSongs(): Track[] {
  const key = useHistoryStore((s) => s.entries.slice(0, RECENT).map((e) => e.itemId).join(','));
  const ids = useMemo(() => (key ? key.split(',') : []), [key]);
  const found = usePlayables(ids).data;
  return useMemo(() => {
    const byId = new Map((found ?? []).map((item) => [item.id, item]));
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item && item.kind === 'track' ? [item] : [];
    });
  }, [ids, found]);
}

function AddSongs({ playlist, inPlaylist, onClose }: { playlist: Playlist; inPlaylist: ReadonlySet<string>; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const typed = useDebouncedValue(query.trim(), 300);
  const search = useTrackSearch(typed);
  const recent = useRecentSongs();
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState<ReadonlySet<string>>(new Set());
  // Said here, as a message at the bottom of the app would be behind this sheet.
  const [problem, setProblem] = useState<string | null>(null);

  const searching = typed.length > 0 && query.trim().length > 0;
  const songs = searching ? (search.data ?? []) : recent;

  const add = (track: Track) => {
    if (inPlaylist.has(track.id) || added.has(track.id) || adding.has(track.id)) return;
    haptics.select();
    setProblem(null);
    setAdding((s) => new Set(s).add(track.id));
    blacApi
      .addToPlaylist(playlist.id, track.id)
      .then(() => {
        recordPlaylistAdd(track.id, playlist.id);
        refreshPlaylistQueries(playlist.id);
        setAdded((s) => new Set(s).add(track.id));
      })
      .catch(() => {
        haptics.error();
        setProblem(`Couldn't add “${track.title}”. Check your connection and try again.`);
      })
      .finally(() =>
        setAdding((s) => {
          const next = new Set(s);
          next.delete(track.id);
          return next;
        }),
      );
  };

  /** What stands in for the list when there is nothing in it. */
  const nothing = !searching ? (
    <Text variant="body" color="textSecondary" style={{ paddingHorizontal: 32, paddingTop: 32, textAlign: 'center' }}>
      Search for a song by its name or artist.
    </Text>
  ) : search.isPending ? (
    <ActivityIndicator color={colors.accent} style={{ paddingTop: 32 }} />
  ) : (
    <Text variant="body" color="textSecondary" style={{ paddingHorizontal: 32, paddingTop: 32, textAlign: 'center' }}>
      {search.isError ? "Can't search right now. Check your connection." : `No songs found for “${typed}”.`}
    </Text>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            Add songs
          </Text>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            to {playlist.name}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Done">
          <Text variant="bodyStrong" color="accent" style={{ fontSize: 16 }}>
            Done
          </Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 14, height: 46, borderRadius: 12, backgroundColor: colors.surfaceAlt }}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          placeholder="Songs or artists"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="Search songs to add"
          style={{ ...fontStyle('400'), flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {problem ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          {problem}
        </Text>
      ) : null}

      <FlatList
        data={songs}
        keyExtractor={(t) => t.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          !searching && songs.length > 0 ? (
            <Text variant="label" color="textSecondary" style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
              Recently played
            </Text>
          ) : undefined
        }
        ListEmptyComponent={nothing}
        renderItem={({ item }) => {
          const done = inPlaylist.has(item.id) || added.has(item.id);
          const busy = adding.has(item.id);
          return (
            <TrackRow
              item={item}
              onPress={() => add(item)}
              label={done ? `${item.title}, already added` : `Add ${item.title}`}
              end={
                <Pressable
                  onPress={() => add(item)}
                  disabled={done || busy}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={done ? 'Added' : `Add ${item.title}`}
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: done ? 0 : 1.5,
                    borderColor: colors.borderStrong,
                    backgroundColor: done ? colors.primary : 'transparent',
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.accent} size="small" />
                  ) : done ? (
                    <Check size={18} color={colors.onPrimary} strokeWidth={3} />
                  ) : (
                    <Plus size={19} color={colors.text} />
                  )}
                </Pressable>
              }
            />
          );
        }}
      />
    </KeyboardAvoidingView>
  );
}

export function AddSongsSheet({ visible, playlist, trackIds, onClose }: { visible: boolean; playlist: Playlist; trackIds: string[]; onClose: () => void }) {
  const inPlaylist = useMemo(() => new Set(trackIds), [trackIds]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <AddSongs playlist={playlist} inPlaylist={inPlaylist} onClose={onClose} />
    </Modal>
  );
}
