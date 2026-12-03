/**
 * What a details page (album, single, artist, playlist, song, mix) shows while it loads: shimmering blocks where its
 * picture, title, buttons and songs will be, so nothing jumps when they arrive.
 */
import { ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTheme } from '@/theme';
import { heroTopPadding, useHeroCoverSize } from './DetailHero';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NumberedRowSkeleton, ShelfSkeleton, Skeleton, SkeletonGroup, TrackRowSkeleton } from './Skeleton';

export function DetailSkeleton({
  label = 'Loading',
  round,
  coverMax,
  numbered,
  shelf,
}: {
  label?: string;
  /** A round picture, as on an artist's page. */
  round?: boolean;
  coverMax?: number;
  /** The songs are a numbered track list, without covers. */
  numbered?: boolean;
  /** A row of covers follows the songs. */
  shelf?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const cover = useHeroCoverSize(coverMax);
  const Row = numbered ? NumberedRowSkeleton : TrackRowSkeleton;
  return (
    <>
      {/* The same bare header as the loaded page, so the picture does not move when it takes over */}
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerShadowVisible: false, headerTintColor: colors.text }} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false}>
        <SkeletonGroup label={label} style={{ gap: 24, paddingBottom: 40 }}>
          <View style={{ alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: heroTopPadding(insets.top), paddingBottom: 22 }}>
            <Skeleton width={cover} height={cover} rounded={round ? cover / 2 : 12} />
            <Skeleton width="62%" height={28} rounded={8} style={{ marginTop: 6 }} />
            <Skeleton width="40%" height={13} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginTop: -16 }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={54} rounded={12} style={{ flex: 1 }} />
            ))}
          </View>
          <View>
            {[0, 1, 2, 3, 4].map((i) => (
              <Row key={i} />
            ))}
          </View>
          {shelf ? <ShelfSkeleton round={round} /> : null}
        </SkeletonGroup>
      </ScrollView>
    </>
  );
}
