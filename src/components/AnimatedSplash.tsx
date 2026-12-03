import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { fontStyle } from '@/theme/fonts';

/** Must match `imageWidth` of the expo-splash-screen plugin in app.json, so the hand-off from the native splash is seamless. */
const LOGO_SIZE = 120;
const BG = '#000000';
const MUTED = '#9A9A9A';
/** Shortest time the animation stays up, so the wordmark is always seen, even when the app is ready instantly. */
const MIN_VISIBLE_MS = 1700;
const TEXT_DELAY_MS = 250;
const TEXT_IN_MS = 900;
const FADE_OUT_MS = 380;
/** The logo holds still a moment, so taking over from the native splash is not seen. */
const LOGO_DELAY_MS = 120;
const OPEN_MS = 520;
const TURN_MS = 1150;
/** How far each oval moves out from the middle, in points. */
const SPREAD = 14;
const BEAT_MS = 420;

/**
 * The logo's three ovals, each a picture the size of the whole logo, so stacked at rest they are exactly the logo the
 * native splash shows. `x` and `y` point from the middle of the logo out through the oval.
 */
const OVALS = [
  { image: require('../../assets/splash-oval-1.png'), x: -0.605, y: -0.796 },
  { image: require('../../assets/splash-oval-2.png'), x: 1, y: -0.03 },
  { image: require('../../assets/splash-oval-3.png'), x: -0.402, y: 0.916 },
];

function Oval({ oval, spread }: { oval: (typeof OVALS)[number]; spread: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: oval.x * spread.value * SPREAD }, { translateY: oval.y * spread.value * SPREAD }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={oval.image} style={styles.logo} resizeMode="contain" fadeDuration={0} />
    </Animated.View>
  );
}

/**
 * The native splash can't animate, so it shows the static logo on black and this overlay takes over
 * from the very same spot. The logo's ovals open outwards, turn once round and spring back together, then beat gently
 * for as long as the app is still loading, while "Blac Music" eases in underneath (fading up and settling its
 * letter-spacing). The whole thing fades away once the app is ready.
 *
 * `ready` = fonts and persisted stores are loaded. `onShown` is called once the overlay has been laid out
 * (time to hide the native splash). The component removes itself when it has faded out.
 */
export function AnimatedSplash({
  ready,
  fontsLoaded,
  onShown,
}: {
  ready: boolean;
  fontsLoaded: boolean;
  onShown: () => void;
}) {
  const [gone, setGone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const textProgress = useSharedValue(0);
  const dotProgress = useSharedValue(0);
  const opacity = useSharedValue(1);
  const spread = useSharedValue(0);
  const turn = useSharedValue(0);
  const beat = useSharedValue(0);

  // Start the wordmark only once the font is loaded, so it never swaps fonts mid-animation.
  useEffect(() => {
    if (!fontsLoaded) return;
    textProgress.value = withDelay(
      TEXT_DELAY_MS,
      withTiming(1, { duration: TEXT_IN_MS, easing: Easing.out(Easing.cubic) }),
    );
    dotProgress.value = withDelay(
      TEXT_DELAY_MS + 500,
      withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
    );
    const timer = setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [fontsLoaded, textProgress, dotProgress]);

  // The logo moves from the same moment as the wordmark: by then the native splash has handed over.
  useEffect(() => {
    if (!fontsLoaded) return;
    spread.value = withDelay(
      LOGO_DELAY_MS,
      withSequence(withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) }), withSpring(0, { damping: 11, stiffness: 130, mass: 0.8 })),
    );
    turn.value = withDelay(LOGO_DELAY_MS, withTiming(1, { duration: TURN_MS, easing: Easing.inOut(Easing.cubic) }));
    beat.value = withDelay(
      MIN_VISIBLE_MS,
      withRepeat(withSequence(withTiming(1, { duration: BEAT_MS, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: BEAT_MS, easing: Easing.in(Easing.quad) })), -1),
    );
  }, [fontsLoaded, spread, turn, beat]);

  useEffect(() => {
    if (!ready || !minElapsed) return;
    opacity.value = withTiming(0, { duration: FADE_OUT_MS, easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) runOnJS(setGone)(true);
    });
  }, [ready, minElapsed, opacity]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }, { scale: 1 + beat.value * 0.07 }] }));
  const rowStyle = useAnimatedStyle(() => ({
    opacity: textProgress.value,
    transform: [{ translateY: (1 - textProgress.value) * 8 }],
  }));
  const spacingStyle = useAnimatedStyle(() => ({ letterSpacing: 7 - textProgress.value * 5 }));
  const musicStyle = useAnimatedStyle(() => ({ opacity: dotProgress.value }));

  if (gone) return null;

  return (
    <Animated.View style={[styles.root, rootStyle]} pointerEvents="auto" onLayout={onShown}>
      <View style={styles.center}>
        <Animated.View style={[styles.logo, logoStyle]}>
          {OVALS.map((oval, i) => (
            <Oval key={i} oval={oval} spread={spread} />
          ))}
        </Animated.View>
        <Animated.View style={[styles.row, rowStyle]}>
          <Animated.Text style={[styles.word, spacingStyle]}>Blac</Animated.Text>
          <Animated.Text style={[styles.word, styles.music, spacingStyle, musicStyle]}> Music</Animated.Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BG,
    zIndex: 1000,
    elevation: 1000,
  },
  // The logo sits exactly at screen centre (like the native splash); the wordmark hangs below it.
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE },
  row: {
    position: 'absolute',
    top: '50%',
    marginTop: LOGO_SIZE / 2 + 26,
    flexDirection: 'row',
  },
  word: { ...fontStyle('600'), fontSize: 22, color: '#FFFFFF' },
  music: { color: MUTED },
});
