import { Pressable } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { backButtonOptions } from '@/theme/backButton';
import { HEADER_TITLE_STYLE } from '@/theme/fonts';
import { withStudioGuard } from '@/components/SuspendedStudio';

/** The YouTube import flow: connect, choose songs, then follow the transfer. One modal with its own back button. */
function YouTubeLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: colors.text,
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: HEADER_TITLE_STYLE,
        headerTitleAlign: 'center',
        ...backButtonOptions,
        contentStyle: { backgroundColor: colors.bg },
        headerRight: () => (
          <Pressable onPress={() => router.dismissAll()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <X size={22} color={colors.textSecondary} />
          </Pressable>
        ),
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Import songs' }} />
      <Stack.Screen name="connect" options={{ title: 'Import from YouTube' }} />
      <Stack.Screen name="review" options={{ title: 'Choose songs' }} />
      <Stack.Screen name="manual" options={{ title: 'Upload songs' }} />
      <Stack.Screen name="transfer/[id]" options={{ title: 'Your transfer' }} />
    </Stack>
  );
}

export default withStudioGuard(YouTubeLayout, { modal: true });
