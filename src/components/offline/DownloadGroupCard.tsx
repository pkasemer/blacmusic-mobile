import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronDown, ChevronUp, Play } from 'lucide-react-native';
import { playQueue } from '@/audio/music/musicEngine';
import type { DownloadGroup } from '@/domain/offline';
import type { Track } from '@/domain/types';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Artwork } from '../Artwork';
import { Text } from '../Text';
import { TrackRow } from '../TrackRow';

/**
 * One artist's, or one release's, downloaded songs: a line with its cover and a Play button, which opens to show the
 * songs. Everything here is on the phone, so it works with no connection.
 */
export function DownloadGroupCard({ group, round, onMore }: { group: DownloadGroup; round?: boolean; onMore?: (track: Track) => void }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const play = (from: number) => playQueue(group.items, from, { shuffle: false, source: { type: 'downloads' } });
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 16 }}>
        <Pressable
          onPress={() => {
            haptics.select();
            setOpen((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${group.title}, ${group.detail}`}
          style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingLeft: 20, opacity: pressed ? 0.7 : 1 })}
        >
          <View style={{ borderRadius: round ? 28 : 0, overflow: 'hidden' }}>
            <Artwork id={group.cover.id} logoUrl={group.cover.artworkUrl} size={56} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="headline" numberOfLines={1}>
              {group.title}
            </Text>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {group.detail}
            </Text>
          </View>
          <Chevron size={18} color={colors.textTertiary} />
        </Pressable>
        <Pressable
          onPress={() => {
            haptics.select();
            play(0);
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Play ${group.title}`}
          style={({ pressed }) => ({ width: 40, height: 40, marginLeft: 8, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 })}
        >
          <Play size={15} color={colors.onPrimary} fill={colors.onPrimary} strokeWidth={0} style={{ marginLeft: 2 }} />
        </Pressable>
      </View>
      {open
        ? group.items.map((item, i) => (
            <TrackRow
              key={item.id}
              item={item}
              compact
              onPress={() => play(i)}
              onMore={onMore && item.kind === 'track' ? () => onMore(item) : undefined}
              separator={i < group.items.length - 1}
            />
          ))
        : null}
    </View>
  );
}
