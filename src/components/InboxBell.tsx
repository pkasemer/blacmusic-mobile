import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useUnreadMessages } from '@/api/blac/inbox';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Text } from './Text';

/** The way into the inbox, with how many messages are unread. */
export function InboxBell() {
  const { colors } = useTheme();
  const router = useRouter();
  const unread = useUnreadMessages();
  return (
    <View style={{ alignItems: 'flex-end', paddingHorizontal: 16, marginBottom: -16 }}>
      <Pressable
        onPress={() => {
          haptics.select();
          router.push('/inbox' as never);
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={unread > 0 ? `Inbox, ${unread} unread` : 'Inbox'}
        style={({ pressed }) => ({ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Bell size={24} color={colors.text} />
        {unread > 0 ? (
          <View style={{ position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
            <Text variant="label" color="onPrimary" style={{ fontSize: 11, lineHeight: 14 }}>
              {unread > 99 ? '99+' : unread}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
