/** The spinning logo shown at the top of the screen while a page pulled to refresh is loading. */
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRefreshStore } from '@/store/refreshStore';
import { useTheme } from '@/theme';
import { LogoSpinner } from './LogoSpinner';

/** Mount once, at the root, over the screens. */
export function RefreshLogo() {
  const loading = useRefreshStore((s) => s.running > 0);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  if (!loading) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 8, left: 0, right: 0, alignItems: 'center' }}>
      {/* On a round plate, so it reads over whatever is behind it */}
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(200)}
        style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}
      >
        <LogoSpinner size={26} label="Refreshing" />
      </Animated.View>
    </View>
  );
}
