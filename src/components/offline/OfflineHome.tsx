import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { groupByArtist, groupByRelease } from '@/domain/offline';
import { playQueue } from '@/audio/music/musicEngine';
import { topInset } from '@/utils/platform';
import { Chip } from '../Chip';
import { PlayAllBar } from '../PlayAllBar';
import { ScreenState } from '../ScreenState';
import { Text } from '../Text';
import { useTrackMenu } from '../TrackActionSheet';
import { TrackRow } from '../TrackRow';
import { DownloadGroupCard } from './DownloadGroupCard';
import { OfflineNotice } from './OfflineNotice';
import { useOfflineItems } from './useOfflineItems';

const RECENT = 6;

/** Home with no connection: what is downloaded, newest first, then by artist or by release. */
export function OfflineHome() {
  const insets = useSafeAreaInsets();
  const items = useOfflineItems();
  const menu = useTrackMenu();
  const [by, setBy] = useState<'artist' | 'release'>('artist');
  const groups = by === 'artist' ? groupByArtist(items) : groupByRelease(items);

  return (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: topInset(insets.top) + 12, paddingBottom: 28, gap: 22 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: 14 }}>
          <Text variant="display" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>
            Offline
          </Text>
          <OfflineNotice />
        </View>

        {items.length === 0 ? (
          <ScreenState kind="empty" title="Nothing downloaded yet" message="When you're back online, download songs and episodes to play them without a connection." />
        ) : (
          <>
            <PlayAllBar items={items} source={{ type: 'downloads' }} />

            <View style={{ gap: 4 }}>
              <Text variant="title" accessibilityRole="header" style={{ paddingHorizontal: 20 }}>
                Recently downloaded
              </Text>
              {items.slice(0, RECENT).map((item, i) => (
                <TrackRow
                  key={item.id}
                  item={item}
                  onPress={() => playQueue(items, i, { shuffle: false, source: { type: 'downloads' } })}
                  onMore={item.kind === 'track' ? () => menu.open(item) : undefined}
                  separator={i < Math.min(items.length, RECENT) - 1}
                />
              ))}
            </View>

            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20 }}>
                <Chip label="Artists" selected={by === 'artist'} onPress={() => setBy('artist')} />
                <Chip label="Albums & singles" selected={by === 'release'} onPress={() => setBy('release')} />
              </View>
              <View>
                {groups.map((group) => (
                  <DownloadGroupCard key={group.key} group={group} round={by === 'artist'} onMore={(track) => menu.open(track)} />
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>
      {menu.sheet}
    </>
  );
}
