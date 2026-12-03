import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { AccessibilityInfo, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radius, useTheme } from '@/theme';

/**
 * Skeleton loading placeholders: flat blocks shaped like the content that is about to appear, with a soft light
 * sweeping across them together. Wrap a set of blocks in `SkeletonGroup` so they share one animation and are announced
 * to screen readers as a single "Loading". With Reduce Motion on, they stay still.
 */
const SweepContext = createContext<SharedValue<number> | null>(null);
const SWEEP_MS = 1400;

export function SkeletonGroup({
  children,
  label = 'Loading',
  style,
}: {
  children: ReactNode;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const sweep = useSharedValue(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    sweep.value = withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(sweep);
  }, [reduceMotion, sweep]);

  return (
    <SweepContext.Provider value={reduceMotion ? null : sweep}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        importantForAccessibility="no-hide-descendants"
        style={style}
      >
        {children}
      </View>
    </SweepContext.Provider>
  );
}

/** One placeholder block. */
export function Skeleton({
  width,
  height,
  rounded = 6,
  style,
}: {
  width?: DimensionValue;
  height: DimensionValue;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useTheme();
  const sweep = useContext(SweepContext);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  // From just off the left edge to just off the right one.
  const moving = useAnimatedStyle(() => ({ left: `${sweep ? sweep.value * 200 - 100 : -100}%` }));
  const light = isDark ? 0.09 : 0.75;

  return (
    <View style={[{ width, height, borderRadius: rounded, overflow: 'hidden', backgroundColor: isDark ? colors.surfaceAlt : colors.border }, style]}>
      {sweep ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, width: '100%' }, moving]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={light} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A bordered card, the same shell the real cards use. */
function SkeletonCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        { borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, backgroundColor: colors.surface },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Looks like a song row: cover, two lines of text, a length. */
export function TrackRowSkeleton() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 8, paddingHorizontal: 20 }}>
      <Skeleton width={52} height={52} rounded={radius.card} />
      <View style={{ flex: 1, gap: 7 }}>
        <Skeleton width="58%" height={14} />
        <Skeleton width="36%" height={11} />
      </View>
      <Skeleton width={28} height={11} />
    </View>
  );
}

/** A row of a numbered track list: the number, two lines of text, a length. */
export function NumberedRowSkeleton() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 8, paddingHorizontal: 20 }}>
      <View style={{ width: 28, alignItems: 'center' }}>
        <Skeleton width={12} height={12} />
      </View>
      <View style={{ flex: 1, gap: 7 }}>
        <Skeleton width="54%" height={14} />
        <Skeleton width="32%" height={11} />
      </View>
      <Skeleton width={28} height={11} />
    </View>
  );
}

/** A list of song rows, for Search. */
export function TrackRowsSkeleton({ count = 7 }: { count?: number }) {
  return (
    <SkeletonGroup label="Loading songs" style={{ gap: 2 }}>
      {Array.from({ length: count }, (_, i) => (
        <TrackRowSkeleton key={i} />
      ))}
    </SkeletonGroup>
  );
}

/** Looks like a shelf: a section title and a few square covers, or round pictures for artists. */
export function ShelfSkeleton({ titleWidth = 110, round }: { titleWidth?: number; round?: boolean }) {
  return (
    <View style={{ gap: 14 }}>
      <Skeleton width={titleWidth} height={22} style={{ marginHorizontal: 20 }} />
      <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 20, overflow: 'hidden' }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: 140, gap: 8 }}>
            <Skeleton width={140} height={140} rounded={round ? 70 : radius.card} />
            <View style={{ gap: 6 }}>
              <Skeleton width="70%" height={14} />
              <Skeleton width="50%" height={11} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One shelf still on its way, further down a page that is already showing. */
export function LoadingShelf({ round }: { round?: boolean }) {
  return (
    <SkeletonGroup>
      <ShelfSkeleton round={round} />
    </SkeletonGroup>
  );
}

/** The whole Home screen below the greeting while it loads. */
export function HomeSkeleton() {
  return (
    <SkeletonGroup label="Loading home" style={{ gap: 28 }}>
      <ShelfSkeleton titleWidth={100} />
      <ShelfSkeleton titleWidth={130} />
      <ShelfSkeleton titleWidth={90} />
    </SkeletonGroup>
  );
}

/** Placeholder for one Settings section: a small caption and a card of rows. */
export function SettingsSectionSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <SkeletonGroup label="Loading settings" style={{ gap: 10 }}>
      <Skeleton width={90} height={11} style={{ marginLeft: 4 }} />
      <SkeletonCard style={{ paddingHorizontal: 16 }}>
        {Array.from({ length: rows }, (_, i) => (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              paddingVertical: 16,
            }}
          >
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="48%" height={14} />
              <Skeleton width="86%" height={11} />
            </View>
            <Skeleton width={46} height={28} rounded={14} />
          </View>
        ))}
      </SkeletonCard>
    </SkeletonGroup>
  );
}
