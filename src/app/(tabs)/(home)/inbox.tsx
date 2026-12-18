import { useCallback } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  markRead,
  refreshInbox,
  removeMessage,
  useInbox,
  type InboxMessage,
} from "@/api/blac/inbox";
import { Artwork } from "@/components/Artwork";
import { ScreenState } from "@/components/ScreenState";
import { useGroupedColors } from "@/components/SettingsList";
import { TabScreen } from "@/components/TabScreen";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { haptics } from "@/utils/haptics";
import { timeAgo } from "@/utils/timeAgo";

/** The page a message leads to, when it names one. */
function pageFor(message: InboxMessage) {
  const id = message.linkId;
  if (!id) return null;
  switch (message.type) {
    case "release":
    case "album":
      return { pathname: "/album/[id]", params: { id } } as const;
    case "artist":
      return { pathname: "/artist/[id]", params: { id } } as const;
    case "playlist":
      return { pathname: "/playlist/[id]", params: { id } } as const;
    case "track":
      return { pathname: "/track/[id]", params: { id } } as const;
    default:
      return null;
  }
}

function Row({ message }: { message: InboxMessage }) {
  const { colors } = useTheme();
  const router = useRouter();
  const open = () => {
    haptics.select();
    if (!message.read) void markRead([message.id]).catch(() => {});
    const page = pageFor(message);
    if (page) router.push(page as never);
  };
  const remove = () => {
    haptics.select();
    void removeMessage(message.id).catch(() => haptics.error());
  };
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: 16,
        paddingRight: 4,
      }}
    >
      <Pressable
        onPress={open}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          gap: 12,
          paddingVertical: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ width: 10, paddingTop: 6 }}>
          {message.read ? null : (
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: colors.accent,
              }}
            />
          )}
        </View>
        {message.imageUrl ? (
          <Artwork id={message.id} logoUrl={message.imageUrl} size={52} />
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            variant={message.read ? "body" : "bodyStrong"}
            numberOfLines={2}
          >
            {message.title}
          </Text>
          {message.body ? (
            <Text variant="caption" color="textSecondary" numberOfLines={3}>
              {message.body}
            </Text>
          ) : null}
          <Text variant="caption" color="textTertiary">
            {timeAgo(Date.parse(message.createdAt))}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={remove}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Delete message"
        style={{ padding: 12 }}
      >
        <X size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

/** What Blac and the artists a listener follows have sent them. */
export default function InboxScreen() {
  const insets = useSafeAreaInsets();
  const g = useGroupedColors();
  const { colors } = useTheme();
  const query = useInbox();
  const messages = query.data?.pages.flatMap((p) => p.messages) ?? [];
  const unread = query.data?.pages[0]?.unread ?? 0;
  const refresh = useCallback(() => void refreshInbox(), []);

  return (
    <TabScreen>
      <FlatList
        style={{ backgroundColor: g.page }}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => <Row message={item} />}
        ItemSeparatorComponent={() => (
          <View
            style={{
              height: 1,
              marginLeft: 16,
              backgroundColor: colors.border,
            }}
          />
        )}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: 4,
          paddingBottom: insets.bottom + 40,
        }}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={refresh}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage)
            void query.fetchNextPage();
        }}
        ListHeaderComponent={
          unread > 0 ? (
            <Pressable
              onPress={() => {
                haptics.select();
                void markRead("all").catch(() => haptics.error());
              }}
              accessibilityRole="button"
              style={{
                alignSelf: "flex-end",
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}
            >
              <Text variant="bodyStrong" color="accent">
                Mark all as read
              </Text>
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator style={{ padding: 32 }} />
          ) : query.isError ? (
            <ScreenState
              kind="error"
              title="Can't load your inbox"
              message="Check your connection and try again."
              actionLabel="Try again"
              onAction={() => void query.refetch()}
            />
          ) : (
            <ScreenState
              kind="empty"
              title="Nothing here yet"
              message="New music from artists you follow and news from Blac show up here."
            />
          )
        }
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <ActivityIndicator style={{ padding: 16 }} />
          ) : undefined
        }
      />
    </TabScreen>
  );
}
