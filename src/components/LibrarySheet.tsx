/**
 * The Library's lists, each in a sheet that slides up over the cards: liked songs, recently played, your playlists and
 * downloads. One layout for all four: the name and count at the top with a close button, a search box for longer lists,
 * the list's own buttons, the list itself, and the mini player along the bottom.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Globe, Lock, Plus, Search, Trash2, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMyPlaylists, usePlayables } from '@/api/blac/queries';
import { playQueue } from '@/audio/music/musicEngine';
import { formatBytes } from '@/cache/imageCache';
import { artistLine } from '@/domain/artists';
import { groupByArtist, groupByRelease } from '@/domain/offline';
import type { DownloadItem, Playable, Playlist } from '@/domain/types';
import { cancelDownload, removeAllDownloads, retryDownload } from '@/offline/downloads';
import { useDownloadStore } from '@/store/downloadStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useHistoryStore } from '@/store/historyStore';
import type { LibrarySection } from '@/store/libraryStore';
import { useCurrentItem, useMusicStore } from '@/store/musicStore';
import { useTheme } from '@/theme';
import { fontStyle } from '@/theme/fonts';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';
import { Chip } from './Chip';
import { LikesDownloadButton } from './LikesDownloadButton';
import { MusicMiniPlayer } from './MusicMiniPlayer';
import { DownloadGroupCard } from './offline/DownloadGroupCard';
import { useOfflineItems } from './offline/useOfflineItems';
import { PlayAllBar } from './PlayAllBar';
import { PlaylistCover } from './PlaylistCover';
import { PlaylistFormSheet } from './PlaylistForm';
import { ScreenState } from './ScreenState';
import { TrackRowsSkeleton } from './Skeleton';
import { Text } from './Text';
import { useTrackMenu } from './TrackActionSheet';
import { TrackRow } from './TrackRow';

/** A search box appears once a list is longer than this. */
const SEARCH_FROM = 8;
/** How long a sheet that has just closed needs before another can slide up. */
const NEXT_SHEET_MS = 350;

export const SECTION_TITLES: Record<LibrarySection, string> = { favourites: 'Liked songs', recent: 'Recently played', playlists: 'Your playlists', downloads: 'Downloads' };

export const countOf = (n: number, items: Playable[]) => {
  const word = items.some((p) => p.kind !== 'track') ? 'item' : 'song';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
};

/** The songs and episodes saved under `ids`, in that order, with whether they are still being looked up. */
export function useSaved(ids: string[]): { items: Playable[]; loading: boolean } {
  const found = usePlayables(ids);
  const items = useMemo(() => {
    const byId = new Map((found.data ?? []).map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  }, [found.data, ids]);
  return { items, loading: found.isLoading };
}

const matches = (item: Playable, typed: string) => `${item.title} ${item.kind === 'track' ? artistLine(item) : item.podcastTitle}`.toLowerCase().includes(typed);

/** The parts every list sheet shares. `children` is the list, told what has been typed in the search box. */
function SheetFrame({ title, detail, searchable, onClose, children }: { title: string; detail: string; searchable: boolean; onClose: () => void; children: (typed: string) => ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const item = useCurrentItem();
  const [query, setQuery] = useState('');
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }}>
      <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginTop: 8 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="title" accessibilityRole="header" numberOfLines={1} style={{ fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 }}>
            {title}
          </Text>
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {detail}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.6 : 1 })}
        >
          <X size={18} color={colors.text} />
        </Pressable>
      </View>
      {searchable ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginBottom: 12, paddingHorizontal: 14, height: 44, borderRadius: 12, backgroundColor: colors.surfaceAlt }}>
          <Search size={17} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${title.toLowerCase()}`}
            placeholderTextColor={colors.textTertiary}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={`Search ${title}`}
            style={{ ...fontStyle('400'), flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={17} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={{ flex: 1, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>{children(searchable ? query.trim().toLowerCase() : '')}</View>
      {item ? <View style={{ paddingTop: 8, paddingBottom: insets.bottom }}>{<MusicMiniPlayer item={item} />}</View> : null}
    </KeyboardAvoidingView>
  );
}

const listProps = {
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: 'on-drag',
  showsVerticalScrollIndicator: false,
  contentContainerStyle: { paddingTop: 12, paddingBottom: 32 },
} as const;

/** Liked songs, or what was played recently. */
function Songs({ section, onClose }: { section: 'favourites' | 'recent'; onClose: () => void }) {
  const likedIds = useFavouritesStore((s) => s.ids);
  const historyKey = useHistoryStore((s) => s.entries.map((e) => e.itemId).join(','));
  const recentIds = useMemo(() => (historyKey ? historyKey.split(',') : []), [historyKey]);
  const ids = section === 'favourites' ? likedIds : recentIds;
  const { items, loading } = useSaved(ids);
  const menu = useTrackMenu();
  return (
    <SheetFrame title={SECTION_TITLES[section]} detail={countOf(ids.length, items)} searchable={items.length > SEARCH_FROM} onClose={onClose}>
      {(typed) => {
        const shown = typed ? items.filter((x) => matches(x, typed)) : items;
        return (
          <>
            <FlatList
              {...listProps}
              data={shown}
              keyExtractor={(x) => x.id}
              ListHeaderComponent={
                typed ? undefined : <PlayAllBar items={items} source={{ type: section }} extra={section === 'favourites' ? <LikesDownloadButton items={items} /> : null} />
              }
              renderItem={({ item, index }) => (
                <TrackRow
                  item={item}
                  // A song searched for plays by itself; otherwise the list plays on from it.
                  onPress={() => playQueue(typed ? [item] : shown, typed ? 0 : index, { source: { type: section } })}
                  onMore={item.kind === 'track' ? () => menu.open(item, { onNavigate: onClose }) : undefined}
                  separator={index < shown.length - 1}
                />
              )}
              ListEmptyComponent={
                typed ? (
                  <ScreenState kind="empty" title="No matches" message="Try another title or artist." />
                ) : loading ? (
                  <TrackRowsSkeleton count={7} />
                ) : section === 'recent' ? (
                  <ScreenState kind="empty" title="Nothing played yet" message="Songs and episodes you play will show up here." />
                ) : (
                  <ScreenState kind="empty" title="No likes yet" message="Tap the heart on a song or episode to keep it here." />
                )
              }
            />
            {menu.sheet}
          </>
        );
      }}
    </SheetFrame>
  );
}

/** One of your playlists: cover, name, whether it is private, and how many songs. */
function PlaylistRow({ playlist, onPress }: { playlist: Playlist; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open playlist ${playlist.name}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 8, paddingHorizontal: 20, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
    >
      <PlaylistCover playlist={playlist} size={52} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text variant="headline" numberOfLines={1}>
          {playlist.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {playlist.isPublic ? <Globe size={12} color={colors.textTertiary} /> : <Lock size={12} color={colors.textTertiary} />}
          <Text variant="caption" color="textSecondary">
            {playlist.isPublic ? 'Public' : 'Private'} · {playlist.trackCount} {playlist.trackCount === 1 ? 'song' : 'songs'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function Playlists({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const query = useMyPlaylists();
  const playlists = query.data ?? [];
  return (
    <SheetFrame title={SECTION_TITLES.playlists} detail={`${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'}`} searchable={playlists.length > SEARCH_FROM} onClose={onClose}>
      {(typed) => {
        const shown = typed ? playlists.filter((p) => p.name.toLowerCase().includes(typed)) : playlists;
        return (
          <FlatList
            {...listProps}
            data={shown}
            keyExtractor={(p) => p.id}
            ListHeaderComponent={
              typed ? undefined : (
                <Pressable
                  onPress={() => {
                    haptics.select();
                    onNew();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 20, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
                >
                  <View style={{ width: 52, height: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
                    <Plus size={24} color={colors.onPrimary} />
                  </View>
                  <Text variant="headline">New playlist</Text>
                </Pressable>
              )
            }
            renderItem={({ item }) => (
              <PlaylistRow
                playlist={item}
                onPress={() => {
                  // The sheet goes, and the playlist opens in the Library behind it.
                  onClose();
                  router.push({ pathname: '/playlist/[id]', params: { id: item.id } });
                }}
              />
            )}
            ListEmptyComponent={
              typed ? (
                <ScreenState kind="empty" title="No matches" message="Try another name." />
              ) : query.isPending ? (
                <ActivityIndicator color={colors.accent} style={{ paddingVertical: 24 }} />
              ) : query.isError ? (
                <ScreenState kind="error" title="Can't load your playlists" message="Check your connection and try again." actionLabel="Retry" onAction={() => void query.refetch()} />
              ) : (
                <ScreenState kind="empty" title="No playlists yet" message="Make a playlist, then add songs to it from the menu on any song." />
              )
            }
          />
        );
      }}
    </SheetFrame>
  );
}

function DownloadRow({ entry, onPlay, onMore }: { entry: DownloadItem; onPlay: () => void; onMore?: () => void }) {
  const { colors } = useTheme();
  const [openedAt] = useState(() => Date.now());
  const expired = entry.state === 'done' && entry.expiresAt !== null && entry.expiresAt < openedAt;
  const status = expired
    ? 'Expired · remove and download again'
    : entry.state === 'done'
      ? entry.sizeBytes
        ? formatBytes(entry.sizeBytes)
        : 'Downloaded'
      : entry.state === 'failed'
        ? 'Failed · tap to retry'
        : `${Math.round(entry.progress * 100)}%`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <TrackRow
          item={entry.item}
          onMore={onMore}
          detail={status}
          detailTone={entry.state === 'failed' ? 'danger' : 'normal'}
          onPress={() => {
            if (entry.state === 'done') onPlay();
            else if (entry.state === 'failed') retryDownload(entry.id);
          }}
        />
      </View>
      <Pressable
        onPress={() => cancelDownload(entry.id)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Remove download ${entry.item.title}`}
        style={{ alignSelf: 'stretch', justifyContent: 'center', paddingRight: 20 }}
      >
        <X size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

function Downloads({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const downloads = useDownloadStore((s) => s.items);
  const entries = useMemo(() => Object.values(downloads).sort((a, b) => b.addedAt - a.addedAt), [downloads]);
  const done = useMemo(() => entries.filter((d) => d.state === 'done'), [entries]);
  const playable = useMemo(() => done.map((d) => d.item), [done]);
  const bytes = done.reduce((sum, d) => sum + (d.sizeBytes ?? 0), 0);
  const [view, setView] = useState<'songs' | 'artists' | 'releases'>('songs');
  const ready = useOfflineItems();
  const groups = useMemo(() => (view === 'artists' ? groupByArtist(ready) : view === 'releases' ? groupByRelease(ready) : []), [view, ready]);
  const menu = useTrackMenu();

  const removeAll = () => {
    haptics.warning();
    Alert.alert('Remove all downloads?', 'Songs and episodes you saved for offline will be deleted from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove all', style: 'destructive', onPress: removeAllDownloads },
    ]);
  };

  const buttons = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
      {entries.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20 }}>
          <Chip label="Songs" selected={view === 'songs'} onPress={() => setView('songs')} />
          <Chip label="Artists" selected={view === 'artists'} onPress={() => setView('artists')} />
          <Chip label="Albums & singles" selected={view === 'releases'} onPress={() => setView('releases')} />
        </View>
      ) : null}
      <PlayAllBar items={playable} source={{ type: 'downloads' }} />
    </View>
  );
  const footer =
    entries.length > 0 ? (
      <Pressable onPress={removeAll} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 }}>
        <Trash2 size={15} color={colors.danger} />
        <Text variant="bodyStrong" color="danger">
          Remove all downloads
        </Text>
      </Pressable>
    ) : undefined;

  return (
    <SheetFrame
      title={SECTION_TITLES.downloads}
      detail={`${done.length} saved${bytes > 0 ? ` · ${formatBytes(bytes)}` : ''}`}
      searchable={entries.length > SEARCH_FROM}
      onClose={onClose}
    >
      {(typed) => (
        <>
          {view !== 'songs' && !typed && entries.length > 0 ? (
            <FlatList
              {...listProps}
              key={view}
              data={groups}
              keyExtractor={(group) => group.key}
              ListHeaderComponent={buttons}
              ListFooterComponent={footer}
              renderItem={({ item }) => <DownloadGroupCard group={item} round={view === 'artists'} onMore={(track) => menu.open(track, { onNavigate: onClose })} />}
              ListEmptyComponent={<ScreenState kind="empty" title="Nothing ready yet" message="Downloads appear here once they have finished." />}
            />
          ) : (
            <FlatList
              {...listProps}
              data={typed ? entries.filter((d) => matches(d.item, typed)) : entries}
              keyExtractor={(entry) => entry.id}
              ListHeaderComponent={typed ? undefined : buttons}
              ListFooterComponent={typed ? undefined : footer}
              renderItem={({ item }) => (
                <DownloadRow
                  entry={item}
                  onMore={item.item.kind === 'track' ? () => menu.open(item.item as Extract<Playable, { kind: 'track' }>, { onNavigate: onClose }) : undefined}
                  onPlay={() => playQueue(typed ? [item.item] : playable, typed ? 0 : Math.max(0, playable.findIndex((p) => p.id === item.id)), { source: { type: 'downloads' } })}
                />
              )}
              ListEmptyComponent={
                typed ? (
                  <ScreenState kind="empty" title="No matches" message="Try another title or artist." />
                ) : (
                  <ScreenState kind="empty" title="Nothing saved offline" message="Songs and episodes you download will play here without a connection." />
                )
              }
            />
          )}
          {menu.sheet}
        </>
      )}
    </SheetFrame>
  );
}

export function LibrarySheet({ section, visible, onClose }: { section: LibrarySection; visible: boolean; onClose: () => void }) {
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  // The mini player at the bottom opens the full player, which lies under this sheet: so the sheet gets out of its way.
  const playerOpen = useMusicStore((s) => s.isFullOpen);
  useEffect(() => {
    if (visible && playerOpen) onClose();
  }, [visible, playerOpen, onClose]);

  const newPlaylist = () => {
    onClose();
    setTimeout(() => setCreating(true), NEXT_SHEET_MS);
  };

  return (
    <>
      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        {section === 'playlists' ? (
          <Playlists onClose={onClose} onNew={newPlaylist} />
        ) : section === 'downloads' ? (
          <Downloads onClose={onClose} />
        ) : (
          <Songs key={section} section={section} onClose={onClose} />
        )}
      </Modal>
      <PlaylistFormSheet visible={creating} onClose={() => setCreating(false)} onDone={(created) => router.push({ pathname: '/playlist/[id]', params: { id: created.id } })} />
    </>
  );
}
