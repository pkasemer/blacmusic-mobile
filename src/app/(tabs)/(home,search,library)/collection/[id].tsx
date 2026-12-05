/**
 * The Library's lists as pages like an album's or a playlist's: liked songs, recently played, your playlists and
 * downloads. A cover and name at the top, the page's buttons, a search box for longer lists, then the list.
 */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, TextInput, View, type ListRenderItem } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDownToLine, Globe, Heart, History, ListMusic, Lock, Plus, Search, Trash2, X, type LucideIcon } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMyPlaylists } from '@/api/blac/queries';
import { playQueue } from '@/audio/music/musicEngine';
import { formatBytes } from '@/cache/imageCache';
import { ActionButton, DetailActions, useSecondaryButton } from '@/components/DetailActions';
import { DetailHero, HeroCover, HeroMeta, HeroTitle, useHeroCoverSize, useHeroScroll } from '@/components/DetailHero';
import { countOf, isSection, SECTION_TITLES, useSaved, type LibrarySection } from '@/components/libraryLists';
import { LikesDownloadButton } from '@/components/LikesDownloadButton';
import { DownloadGroupCard } from '@/components/offline/DownloadGroupCard';
import { useOfflineItems } from '@/components/offline/useOfflineItems';
import { PlaylistCover } from '@/components/PlaylistCover';
import { PlaylistFormSheet } from '@/components/PlaylistForm';
import { ScreenState } from '@/components/ScreenState';
import { TrackRowsSkeleton } from '@/components/Skeleton';
import { TabScreen } from '@/components/TabScreen';
import { Text } from '@/components/Text';
import { useTrackMenu } from '@/components/TrackActionSheet';
import { TrackRow } from '@/components/TrackRow';
import { artistLine } from '@/domain/artists';
import { groupByArtist, groupByRelease } from '@/domain/offline';
import type { DownloadItem, Playable, Playlist } from '@/domain/types';
import { cancelDownload, removeAllDownloads, retryDownload } from '@/offline/downloads';
import { useDownloadStore } from '@/store/downloadStore';
import { useFavouritesStore } from '@/store/favouritesStore';
import { useHistoryStore } from '@/store/historyStore';
import { useTheme } from '@/theme';
import { fontStyle } from '@/theme/fonts';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';

/** A search box appears once a list is longer than this. */
const SEARCH_FROM = 8;
const ICONS: Record<LibrarySection, LucideIcon> = { favourites: Heart, recent: History, playlists: ListMusic, downloads: ArrowDownToLine };

const matches = (item: Playable, typed: string) => `${item.title} ${item.kind === 'track' ? artistLine(item) : item.podcastTitle}`.toLowerCase().includes(typed);

/** The first four covers as a mosaic, or the list's icon on the brand colour while it has none. */
function ListCover({ section, covers, size }: { section: LibrarySection; covers: string[]; size: number }) {
  const { colors } = useTheme();
  const Icon = ICONS[section];
  if (covers.length > 0) return <PlaylistCover playlist={{ id: section, artworkUrl: null, artworkUrls: covers }} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
      <Icon size={size * 0.36} color={colors.onPrimary} />
    </View>
  );
}

const coversOf = (items: Playable[]) => [...new Set(items.flatMap((x) => (x.artworkUrl ? [x.artworkUrl] : [])))].slice(0, 4);

interface PageProps<T> {
  section: LibrarySection;
  detail: string;
  covers: string[];
  /** The page's buttons, under the cover. */
  actions?: ReactNode;
  data: readonly T[];
  keyOf: (item: T) => string;
  render: ListRenderItem<T>;
  /** How many entries there are before searching: a long list gets a search box. */
  total: number;
  query: string;
  onQuery: (query: string) => void;
  empty: ReactElement | null;
  /** Anything laid over the page, such as a menu. */
  children?: ReactNode;
}

/** The layout the four pages share. */
function CollectionPage<T>({ section, detail, covers, actions, data, keyOf, render, total, query, onQuery, empty, children }: PageProps<T>) {
  const { colors } = useTheme();
  const button = useSecondaryButton();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useHeroScroll();
  const cover = useHeroCoverSize(240);
  const title = SECTION_TITLES[section];
  const header = (
    <View style={{ gap: 16, paddingBottom: 10 }}>
      <DetailHero scrollY={scrollY} name={title} coverSize={cover} artwork={{ id: section, logoUrl: covers[0] ?? null }}>
        <HeroCover size={cover}>
          <ListCover section={section} covers={covers} size={cover} />
        </HeroCover>
        <HeroTitle>{title}</HeroTitle>
        <HeroMeta>{detail}</HeroMeta>
      </DetailHero>
      {actions}
      {total > SEARCH_FROM ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, paddingHorizontal: 14, height: 48, borderRadius: 12, borderCurve: 'continuous', borderWidth: 1, borderColor: button.border }}>
          <Search size={17} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder={`Search ${title.toLowerCase()}`}
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.accent}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={`Search ${title}`}
            style={{ ...fontStyle('400'), flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 }}
          />
          {query ? (
            <Pressable onPress={() => onQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={17} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  return (
    <TabScreen>
      <Animated.FlatList
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ backgroundColor: colors.bg }}
        data={data}
        keyExtractor={keyOf}
        renderItem={render}
        ListHeaderComponent={header}
        ListEmptyComponent={empty ?? undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      />
      {children}
    </TabScreen>
  );
}

const noMatches = <ScreenState kind="empty" title="No matches" message="Try another title, artist or name." />;

/** Liked songs, or what was played recently. */
function Songs({ section }: { section: 'favourites' | 'recent' }) {
  const likedIds = useFavouritesStore((s) => s.ids);
  const historyKey = useHistoryStore((s) => s.entries.map((e) => e.itemId).join(','));
  const recentIds = useMemo(() => (historyKey ? historyKey.split(',') : []), [historyKey]);
  const ids = section === 'favourites' ? likedIds : recentIds;
  const { items, loading } = useSaved(ids);
  const [query, setQuery] = useState('');
  const typed = query.trim().toLowerCase();
  const shown = typed ? items.filter((x) => matches(x, typed)) : items;
  const menu = useTrackMenu();
  return (
    <CollectionPage
      section={section}
      detail={countOf(ids.length, items)}
      covers={coversOf(items)}
      actions={
        items.length > 0 ? (
          <DetailActions
            items={items}
            source={{ type: section }}
            // On the likes, downloading them is a button of its own beside Play and Shuffle, which are icons there.
            direct
            wide={section === 'favourites'}
            actions={section === 'favourites' ? [<LikesDownloadButton key="download" items={items} />] : []}
          />
        ) : null
      }
      data={shown}
      keyOf={(x) => x.id}
      render={({ item, index }) => (
        <TrackRow
          item={item}
          // A song searched for plays by itself; otherwise the list plays on from it.
          onPress={() => playQueue(typed ? [item] : shown, typed ? 0 : index, { source: { type: section } })}
          onMore={item.kind === 'track' ? () => menu.open(item) : undefined}
          separator={index < shown.length - 1}
        />
      )}
      total={items.length}
      query={query}
      onQuery={setQuery}
      empty={
        typed ? (
          noMatches
        ) : loading ? (
          <TrackRowsSkeleton count={6} />
        ) : section === 'recent' ? (
          <ScreenState kind="empty" title="Nothing played yet" message="Songs and episodes you play will show up here." />
        ) : (
          <ScreenState kind="empty" title="No likes yet" message="Tap the heart on a song or episode to keep it here." />
        )
      }
    >
      {menu.sheet}
    </CollectionPage>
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

function Playlists() {
  const { colors } = useTheme();
  const router = useRouter();
  const found = useMyPlaylists();
  const playlists = found.data ?? [];
  const [query, setQuery] = useState('');
  const typed = query.trim().toLowerCase();
  const [creating, setCreating] = useState(false);
  const covers = [...new Set(playlists.flatMap((p) => p.artworkUrl ?? p.artworkUrls[0] ?? []))].slice(0, 4);
  return (
    <CollectionPage
      section="playlists"
      detail={`${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'}`}
      covers={covers}
      actions={
        <Pressable
          onPress={() => {
            haptics.select();
            setCreating(true);
          }}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, marginHorizontal: 20, marginTop: -16, borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 })}
        >
          <Plus size={19} color={colors.onPrimary} />
          <Text variant="bodyStrong" color="onPrimary">
            New playlist
          </Text>
        </Pressable>
      }
      data={typed ? playlists.filter((p) => p.name.toLowerCase().includes(typed)) : playlists}
      keyOf={(p) => p.id}
      render={({ item }) => <PlaylistRow playlist={item} onPress={() => router.push({ pathname: '/playlist/[id]', params: { id: item.id } })} />}
      total={playlists.length}
      query={query}
      onQuery={setQuery}
      empty={
        typed ? (
          noMatches
        ) : found.isPending ? (
          <TrackRowsSkeleton count={4} />
        ) : found.isError ? (
          <ScreenState kind="error" title="Can't load your playlists" message="Check your connection and try again." actionLabel="Retry" onAction={() => void found.refetch()} />
        ) : (
          <ScreenState kind="empty" title="No playlists yet" message="Make a playlist, then add songs to it." />
        )
      }
    >
      <PlaylistFormSheet visible={creating} onClose={() => setCreating(false)} onDone={(created) => router.push({ pathname: '/playlist/[id]', params: { id: created.id } })} />
    </CollectionPage>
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
      <Pressable onPress={() => cancelDownload(entry.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove download ${entry.item.title}`} style={{ alignSelf: 'stretch', justifyContent: 'center', paddingRight: 20 }}>
        <X size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

type DownloadView = 'songs' | 'artists' | 'releases';
const VIEWS: { value: DownloadView; label: string }[] = [
  { value: 'songs', label: 'Songs' },
  { value: 'artists', label: 'Artists' },
  { value: 'releases', label: 'Albums & singles' },
];

function Views({ view, onChange }: { view: DownloadView; onChange: (view: DownloadView) => void }) {
  const { colors } = useTheme();
  const button = useSecondaryButton();
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20 }} accessibilityRole="tablist">
      {VIEWS.map(({ value, label }) => {
        const chosen = view === value;
        return (
          <Pressable
            key={value}
            onPress={() => {
              haptics.select();
              onChange(value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: chosen }}
            style={({ pressed }) => ({
              // The longest name gets the most room.
              flexGrow: value === 'releases' ? 1.6 : 1,
              flexBasis: 0,
              height: 40,
              borderRadius: 12,
              borderCurve: 'continuous',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: chosen ? colors.primary : button.border,
              backgroundColor: chosen ? colors.primary : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 14, color: chosen ? colors.onPrimary : button.ink }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Downloads() {
  const button = useSecondaryButton();
  const downloads = useDownloadStore((s) => s.items);
  const entries = useMemo(() => Object.values(downloads).sort((a, b) => b.addedAt - a.addedAt), [downloads]);
  const done = useMemo(() => entries.filter((d) => d.state === 'done'), [entries]);
  const playable = useMemo(() => done.map((d) => d.item), [done]);
  const bytes = done.reduce((sum, d) => sum + (d.sizeBytes ?? 0), 0);
  const [view, setView] = useState<DownloadView>('songs');
  const ready = useOfflineItems();
  const groups = useMemo(() => (view === 'artists' ? groupByArtist(ready) : view === 'releases' ? groupByRelease(ready) : []), [view, ready]);
  const [query, setQuery] = useState('');
  const typed = query.trim().toLowerCase();
  const menu = useTrackMenu();
  const grouped = view !== 'songs' && !typed;

  const removeAll = () => {
    haptics.warning();
    Alert.alert('Remove all downloads?', 'Songs and episodes you saved for offline will be deleted from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove all', style: 'destructive', onPress: removeAllDownloads },
    ]);
  };

  const shared = {
    section: 'downloads' as const,
    detail: `${done.length} saved${bytes > 0 ? ` · ${formatBytes(bytes)}` : ''}`,
    covers: coversOf(playable),
    total: entries.length,
    query,
    onQuery: setQuery,
    actions: (
      <View style={{ gap: 16 }}>
        {entries.length > 0 ? (
          <DetailActions wide items={playable} source={{ type: 'downloads' }} actions={[<ActionButton key="remove" label="Remove all" hint="Remove all downloads" icon={<Trash2 size={18} color={button.ink} />} onPress={removeAll} />]} />
        ) : null}
        {entries.length > 0 ? <Views view={view} onChange={setView} /> : null}
      </View>
    ),
  };

  if (grouped && entries.length > 0) {
    return (
      <CollectionPage
        key="groups"
        {...shared}
        data={groups}
        keyOf={(g) => g.key}
        render={({ item }) => <DownloadGroupCard group={item} round={view === 'artists'} onMore={(track) => menu.open(track)} />}
        empty={<ScreenState kind="empty" title="Nothing ready yet" message="Downloads appear here once they have finished." />}
      >
        {menu.sheet}
      </CollectionPage>
    );
  }
  return (
    <CollectionPage
      key="songs"
      {...shared}
      data={typed ? entries.filter((d) => matches(d.item, typed)) : entries}
      keyOf={(d) => d.id}
      render={({ item }) => {
        const song = item.item;
        return (
          <DownloadRow
            entry={item}
            onMore={song.kind === 'track' ? () => menu.open(song) : undefined}
            onPlay={() => playQueue(typed ? [song] : playable, typed ? 0 : Math.max(0, playable.findIndex((p) => p.id === item.id)), { source: { type: 'downloads' } })}
          />
        );
      }}
      empty={typed ? noMatches : <ScreenState kind="empty" title="Nothing saved offline" message="Songs and episodes you download will play here without a connection." />}
    >
      {menu.sheet}
    </CollectionPage>
  );
}

export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const section = isSection(id) ? id : 'favourites';
  if (section === 'playlists') return <Playlists />;
  if (section === 'downloads') return <Downloads />;
  return <Songs key={section} section={section} />;
}
