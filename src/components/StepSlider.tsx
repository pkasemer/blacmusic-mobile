import { useCallback, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

const TRACK_HEIGHT = 4;
const THUMB = 22;
const TOUCH_HEIGHT = 36;

/** A slider that moves in whole steps from 0 to `max`, set by tapping or dragging. */
export function StepSlider({ value, max, onChange, label }: { value: number; max: number; onChange: (value: number) => void; label: string }) {
  const { colors } = useTheme();
  const width = useSharedValue(0);
  const step = useSharedValue(value);
  useEffect(() => {
    step.value = value;
  }, [value, step]);

  const choose = useCallback(
    (next: number) => {
      haptics.select();
      onChange(next);
    },
    [onChange],
  );

  /* eslint-disable react-hooks/immutability -- Reanimated shared values are mutable by design. */
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => {
          const next = Math.round(Math.min(1, Math.max(0, e.x / Math.max(1, width.value))) * max);
          if (next !== step.value) {
            step.value = next;
            scheduleOnRN(choose, next);
          }
        })
        .onUpdate((e) => {
          const next = Math.round(Math.min(1, Math.max(0, e.x / Math.max(1, width.value))) * max);
          if (next !== step.value) {
            step.value = next;
            scheduleOnRN(choose, next);
          }
        }),
    [width, step, max, choose],
  );
  /* eslint-enable react-hooks/immutability */

  const percent = (Math.min(max, Math.max(0, value)) / max) * 100;
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(Math.min(max, Math.max(0, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
        onLayout={(e) => {
          // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values are mutable by design.
          width.value = e.nativeEvent.layout.width;
        }}
        style={{ height: TOUCH_HEIGHT, justifyContent: 'center' }}
      >
        <View style={{ height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: colors.borderStrong, overflow: 'hidden' }}>
          <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.accent }} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${percent}%`,
            marginLeft: -(THUMB / 2),
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderStrong,
          }}
        />
      </View>
    </GestureDetector>
  );
}
