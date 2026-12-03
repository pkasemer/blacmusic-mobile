import { Platform, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/theme';

function Back() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={{ marginLeft: -6, marginRight: 8 }}>
      <ChevronLeft size={30} color={colors.text} />
    </Pressable>
  );
}

/** Header options that put iPhone's back chevron on Android in place of its arrow. iPhone keeps its own. */
export const backButtonOptions =
  Platform.OS === 'android' ? { headerBackVisible: false, headerLeft: ({ canGoBack }: { canGoBack?: boolean }) => (canGoBack ? <Back /> : null) } : {};
