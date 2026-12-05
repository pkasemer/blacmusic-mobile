import { useId, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme';

/**
 * A tappable surface with a soft grey gradient: pale grey with dark ink in light mode, dark grey with light ink in
 * dark mode (black and white only). Whatever is passed as `children` is drawn on top.
 */
export function GradientSurface({
  onPress,
  label,
  style,
  children,
}: {
  onPress: () => void;
  label: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { isDark } = useTheme();
  const [from, to] = isDark ? ['#3A3A3C', '#1C1C1E'] : ['#F2F2F7', '#D8D8DD'];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          borderRadius: 18,
          borderCurve: 'continuous',
          overflow: 'hidden',
          // Fully lit: each card opens its own page, so none stands as the one picked.
          opacity: pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <Svg key={isDark ? 'dark' : 'light'} width="100%" height="100%">
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
      {children}
    </Pressable>
  );
}
