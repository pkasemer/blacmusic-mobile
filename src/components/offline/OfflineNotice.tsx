import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { retryConnection, useNetworkStore } from '@/network/network';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from '../Text';

/** Says why only downloads are showing, with a button to look again. It goes away by itself once Blac answers. */
export function OfflineNotice() {
  const { colors } = useTheme();
  const noConnection = useNetworkStore((s) => s.online === false);
  const [checking, setChecking] = useState(false);

  const retry = async () => {
    haptics.select();
    setChecking(true);
    try {
      await retryConnection();
    } finally {
      setChecking(false);
    }
  };

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt }}
    >
      <WifiOff size={20} color={colors.textSecondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{noConnection ? "You're offline" : "Can't reach Blac"}</Text>
        <Text variant="caption" color="textSecondary">
          {noConnection ? 'Showing what is downloaded on this phone.' : 'Your connection may have no internet. Showing your downloads.'}
        </Text>
      </View>
      <Pressable onPress={() => void retry()} disabled={checking} hitSlop={10} accessibilityRole="button" accessibilityLabel="Try again" style={{ minWidth: 64, alignItems: 'flex-end' }}>
        {checking ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <Text variant="bodyStrong" color="accent">
            Try again
          </Text>
        )}
      </Pressable>
    </View>
  );
}
