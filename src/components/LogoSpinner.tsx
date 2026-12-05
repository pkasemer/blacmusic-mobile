/**
 * Blac's own loading mark: the logo's three ovals turning, opening out a little and drawing back as they go. Used where
 * the music is loading and while a page is pulled to refresh. With Reduce Motion on, the logo simply sits still.
 */
import { useEffect } from 'react';
import { Image, StyleSheet, View, type ColorValue } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

const TURN_MS = 1100;
const BREATH_MS = 550;
/** How far each oval moves out at the top of a breath, as a share of the logo's size. */
const SPREAD = 0.08;

/** Each picture is the size of the whole logo; `x` and `y` point from its middle out through the oval. */
const OVALS = [
  { image: require('../../assets/splash-oval-1.png'), x: -0.605, y: -0.796 },
  { image: require('../../assets/splash-oval-2.png'), x: 1, y: -0.03 },
  { image: require('../../assets/splash-oval-3.png'), x: -0.402, y: 0.916 },
];

function Oval({ oval, size, breath, color }: { oval: (typeof OVALS)[number]; size: number; breath: SharedValue<number>; color?: ColorValue }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: oval.x * breath.value * size * SPREAD }, { translateY: oval.y * breath.value * size * SPREAD }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={oval.image} style={{ width: size, height: size }} resizeMode="contain" tintColor={color} fadeDuration={0} />
    </Animated.View>
  );
}

export function LogoSpinner({ size = 24, color, label = 'Loading' }: { size?: number; /** One colour for the mark; without it, the logo's own purple. */ color?: ColorValue; label?: string }) {
  const turn = useSharedValue(0);
  const breath = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: TURN_MS, easing: Easing.linear }), -1, false));
    breath.set(
      withRepeat(withSequence(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: BREATH_MS, easing: Easing.inOut(Easing.quad) })), -1, false),
    );
    return () => {
      cancelAnimation(turn);
      cancelAnimation(breath);
    };
  }, [turn, breath]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, spin]}>
        {OVALS.map((oval, i) => (
          <Oval key={i} oval={oval} size={size} breath={breath} color={color} />
        ))}
      </Animated.View>
    </View>
  );
}
