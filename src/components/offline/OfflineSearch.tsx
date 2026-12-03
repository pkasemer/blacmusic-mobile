import { useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playQueue } from '@/audio/music/musicEngine';
import { searchDownloads } from '@/domain/offline';
import { radius, useTheme } from '@/theme';
import { fontStyle } from '@/theme/fonts';
import { haptics } from '@/utils/haptics';
import { topInset } from '@/utils/platform';
import { ScreenState } from '../ScreenState';
import { Text } from '../Text';
import { useTrackMenu } from '../TrackActionSheet';
import { TrackRow } from '../TrackRow';
import { OfflineNotice } from './OfflineNotice';
import { useOfflineItems } from './useOfflineItems';

/** Search with no connection: it looks through the downloads, as you type. Tapping a result plays it. */
export function OfflineSearch() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const items = useOfflineItems();
  const menu = useTrackMenu();
  const [query, setQuery] = useState('');
  const found = searchDownloads(items, query);
  const typed = query.trim().length > 0;

  const header = (
    <View style={{ gap: 14, paddingBottom: 8 }}>
      <Text variant="display" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>
        Search
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, height: 50, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt }}>
        <Search size={19} color={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search your downloads"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search your downloads"
          style={{ flex: 1, ...fontStyle('400'), fontSize: 16, color: colors.text, paddingVertical: 0 }}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => {
              haptics.select();
              setQuery('');
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <OfflineNotice />
      {items.length > 0 ? (
        <Text variant="caption" color="textTertiary" style={{ paddingHorizontal: 20 }}>
          {typed ? `${found.length} ${found.length === 1 ? 'download' : 'downloads'} found` : 'Downloaded'}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        data={found}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <TrackRow
            item={item}
            // A song searched for plays by itself; the plain list of downloads plays on from the tapped one.
            onPress={() => playQueue(typed ? [item] : found, typed ? 0 : index, { shuffle: false, source: { type: 'downloads' } })}
            onMore={item.kind === 'track' ? () => menu.open(item) : undefined}
            separator={index < found.length - 1}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <ScreenState
            kind="empty"
            title={items.length === 0 ? 'Nothing downloaded yet' : 'No downloads match'}
            message={items.length === 0 ? 'Download songs while online to find and play them here.' : 'Try another title, artist or album. Searching all of Blac needs a connection.'}
          />
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: topInset(insets.top) + 12, paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      />
      {menu.sheet}
    </>
  );
}
