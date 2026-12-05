import type { ComponentType } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { VideoAirPlayButtonProps } from 'expo-video';

/**
 * Apple's own AirPlay button (`AVRoutePickerView`, from expo-video): tapping it shows the iPhone's list of speakers and
 * TVs. A build made before expo-video was added does not have it, and asking for the package there would crash, so it
 * is only loaded when the app has it.
 */
const NativeButton: ComponentType<VideoAirPlayButtonProps> | null =
  Platform.OS === 'ios' && requireOptionalNativeModule('ExpoVideo')
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where the build has it
      (require('expo-video') as typeof import('expo-video')).VideoAirPlayButton
    : null;

/** Whether this phone and build can offer AirPlay. */
export const hasAirPlay = NativeButton !== null;

/**
 * Apple's button, drawn clear and stretched over whatever it lies on, so a tap anywhere there opens the list of
 * speakers and TVs.
 */
export function AirPlayOverlay() {
  if (!NativeButton) return null;
  // Speakers and TVs alike: this is music, so screens are not listed first.
  return <NativeButton tint="transparent" activeTint="transparent" prioritizeVideoDevices={false} accessibilityLabel="AirPlay" style={StyleSheet.absoluteFill} />;
}
