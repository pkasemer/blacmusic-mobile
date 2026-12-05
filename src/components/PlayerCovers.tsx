/**
 * The full player's cover, with the covers of the songs before and after waiting at its sides. They slide as one with
 * the finger. Each keeps its place in the queue, so when the song changes (by a swipe, a button or on its own) the
 * strip only has to glide there: no picture is swapped under your eyes, and the neighbours have loaded already.
 */
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming, type AnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { nextTrack, skipToPrevious } from '@/audio/music/musicEngine';
import type { Playable } from '@/domain/types';
import { useMusicStore } from '@/store/musicStore';
import { Artwork } from './Artwork';
import { SweeperArt } from './Sweeper';

const GLIDE = { duration: 280, easing: Easing.out(Easing.cubic) };
const BACK = { damping: 26, stiffness: 260, mass: 0.8 };
/** If the song has not changed this long after a swipe asked for it, the cover comes back. */
const GIVE_UP_MS = 1500;

/** One cover, `place` songs into the queue. */
function Slot({ place, position, width, children }: { place: number; position: SharedValue<number>; width: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (place - position.value) * width }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, style]}>{children}</Animated.View>;
}

export function PlayerCovers({ size, width, coverStyle }: { size: number; width: number; coverStyle: AnimatedStyle<ViewStyle> }) {
  const queue = useMusicStore((s) => s.queue);
  const index = useMusicStore((s) => s.index);
  const repeat = useMusicStore((s) => s.repeat);
  const sweeping = useMusicStore((s) => s.sweeper !== null);

  // Where the strip is, counted in songs: `index` at rest, between two while it moves.
  const position = useSharedValue(index);
  useEffect(() => {
    // A step to a neighbour glides; a jump further off, or to another list, is simply there.
    position.set(Math.abs(index - position.get()) > 1.5 ? index : withTiming(index, GLIDE));
  }, [index, position]);

  /** The song the finger moved to is asked for. */
  const change = (forward: boolean) => {
    const from = useMusicStore.getState().index;
    if (forward) nextTrack();
    else skipToPrevious();
    setTimeout(() => {
      if (useMusicStore.getState().index === from) position.set(withSpring(from, BACK));
    }, GIVE_UP_MS);
  };
  /** A swipe with no song that way in the queue: the player does what it can (looks for more, or starts over). */
  const atTheEdge = (forward: boolean) => (forward ? nextTrack() : skipToPrevious());

  const hasNext = index < queue.length - 1 || repeat === 'all';
  const hasPrevious = index > 0;

  const swipe = Gesture.Pan()
    .enabled(!sweeping)
    .activeOffsetX([-14, 14])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      const moved = -e.translationX / width;
      const open = moved > 0 ? hasNext : hasPrevious;
      // With nothing that way the cover only gives a little.
      position.set(index + Math.max(-1, Math.min(1, open ? moved : moved * 0.25)));
    })
    .onEnd((e) => {
      const forward = e.translationX < 0;
      const far = Math.abs(e.translationX) > width * 0.25 || Math.abs(e.velocityX) > 600;
      const open = forward ? hasNext : hasPrevious;
      if (far && open) {
        position.set(withTiming(index + (forward ? 1 : -1), GLIDE));
        scheduleOnRN(change, forward);
        return;
      }
      position.set(withSpring(index, BACK));
      if (far) scheduleOnRN(atTheEdge, forward);
    })
    .onFinalize((_, finished) => {
      if (!finished) position.set(withSpring(index, BACK));
    });

  const shadow: ViewStyle = { width: size, height: size, borderRadius: 14, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 26, shadowOffset: { width: 0, height: 14 } };

  const cover = (item: Playable) => (
    <Animated.View style={[shadow, coverStyle]}>
      <Artwork id={item.id} logoUrl={item.artworkUrl} size={size} />
    </Animated.View>
  );

  // The playing song and the one each side of it (round the ends when the list repeats).
  const places = [index - 1, index, index + 1].flatMap((place) => {
    const item = queue[repeat === 'all' && queue.length > 1 ? (place + queue.length) % queue.length : place];
    return item ? [{ place, item }] : [];
  });

  return (
    <GestureDetector gesture={swipe}>
      <View
        accessible
        accessibilityLabel="Cover. Swipe sideways to change the song"
        accessibilityActions={[{ name: 'next', label: 'Next song' }, { name: 'previous', label: 'Previous song' }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'next' ? nextTrack() : skipToPrevious())}
        style={{ width, height: size }}
      >
        {sweeping ? (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <Animated.View style={[shadow, coverStyle]}>
              <SweeperArt size={size} corner={14} />
            </Animated.View>
          </View>
        ) : (
          places.map(({ place, item }) => (
            <Slot key={`${place}-${item.id}`} place={place} position={position} width={width}>
              {cover(item)}
            </Slot>
          ))
        )}
      </View>
    </GestureDetector>
  );
}
