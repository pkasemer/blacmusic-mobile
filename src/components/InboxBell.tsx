import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useUnreadMessages } from '@/api/blac/inbox';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';

/** The way into the inbox, in the row of round buttons at the top of Home, with how many messages are unread. */
export function InboxBell() {
  const { colors } = useTheme();
  const router = useRouter();
  const unread = useUnreadMessages();
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        // The bell is on Home: name its tab, or the page can open in another tab's stack (the Search tab).
        router.push('/(home)/inbox' as never);
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Inbox, ${unread} unread` : 'Inbox'}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt, opacity: pressed ? 0.7 : 1 })}
    >
      <Bell size={20} color={colors.text} />
      {unread > 0 ? (
        <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
          <Text variant="label" color="onPrimary" style={{ fontSize: 11, lineHeight: 14 }}>
            {unread > 99 ? '99+' : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
