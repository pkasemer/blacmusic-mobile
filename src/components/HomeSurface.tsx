import { FlatList, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { pageForTarget, type Banner, type Pin } from '@/api/blac/surface';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Artwork } from './Artwork';
import { Avatar } from './Avatar';
import { Text } from './Text';

/** The team's message at the top of Home: a picture, a line or two, and a tap that opens what it is about. */
export function HomeBanner({ banner }: { banner: Banner }) {
  const { colors } = useTheme();
  const router = useRouter();
  const page = pageForTarget(banner.type, banner.linkId);
  return (
    <Pressable
      disabled={!page}
      onPress={() => {
        haptics.select();
        if (page) router.push(page as never);
      }}
      accessibilityRole={page ? 'button' : 'text'}
      accessibilityLabel={banner.body ? `${banner.title}. ${banner.body}` : banner.title}
      style={({ pressed }) => ({
        marginHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 12,
        borderRadius: radius.card,
        borderCurve: 'continuous',
        backgroundColor: colors.surfaceAlt,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {banner.imageUrl ? <Artwork id={banner.id} logoUrl={banner.imageUrl} size={64} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline" numberOfLines={2}>
          {banner.title}
        </Text>
        {banner.body ? (
          <Text variant="caption" color="textSecondary" numberOfLines={3}>
            {banner.body}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const CARD = 140;

/** "new_this_week" as "New this week". */
export const slotTitle = (slot: string) => {
  const words = slot.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** One row the team pinned to Home: releases, artists and playlists in the order they set. */
export function PinsShelf({ slot, pins }: { slot: string; pins: Pin[] }) {
  const router = useRouter();
  if (pins.length === 0) return null;
  return (
    <View style={{ gap: 14 }}>
      <Text variant="title" style={{ paddingHorizontal: 20 }}>
        {slotTitle(slot)}
      </Text>
      <FlatList
        horizontal
        data={pins}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
        renderItem={({ item }) => {
          const { target } = item;
          const page = pageForTarget(target.targetType, target.targetId);
          return (
            <Pressable
              disabled={!page}
              onPress={() => {
                haptics.select();
                if (page) router.push(page as never);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${target.title}`}
              style={({ pressed }) => ({ width: CARD, gap: 8, opacity: pressed ? 0.7 : 1 })}
            >
              {target.targetType === 'artist' ? (
                <View style={{ alignItems: 'center' }}>
                  <Avatar url={target.imageUrl} name={target.title} size={CARD} />
                </View>
              ) : (
                <Artwork id={target.targetId} logoUrl={target.imageUrl || null} size={CARD} />
              )}
              <Text variant="headline" numberOfLines={1} style={target.targetType === 'artist' ? { textAlign: 'center' } : undefined}>
                {target.title}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
