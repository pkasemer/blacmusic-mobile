import { Tabs } from 'expo-router';
import { AudioLines, LayoutGrid, Search, Settings, type LucideIcon } from 'lucide-react-native';
import { Image, Pressable, StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsArtist } from '@/store/artistStore';
import { useTheme } from '@/theme';
import { FONT_FAMILIES } from '@/theme/fonts';

/** Height of the bar above the system's navigation area, as on iPhone (49) with a little more room for fingers. */
const BAR_HEIGHT = 54;
const ICON = 25;

/** Entypo's folder, the Library's icon. */
const folderIcon = ({ color }: { color: ColorValue }) => (
  <Image source={require('../../../assets/icons/tab-library.png')} style={{ width: ICON, height: ICON }} tintColor={color as string} />
);

/**
 * Android draws its own tab bar that looks like the iPhone one: a flat bar with a hairline, outline icons that fill
 * or thicken when chosen, small labels, and no Material pill or ripple. iPhone keeps the system bar (`_layout.tsx`).
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const isArtist = useIsArtist();

  /** `fills`: the shape can be filled in when chosen. Line shapes are drawn bolder instead. */
  const icon = (Icon: LucideIcon, fills = false) =>
    function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
      return <Icon size={ICON} color={color as string} strokeWidth={focused ? 2.5 : 1.9} fill={focused && fills ? (color as string) : 'none'} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: BAR_HEIGHT + insets.bottom,
          backgroundColor: colors.bg,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          elevation: 0,
        },
        tabBarLabelStyle: { fontFamily: FONT_FAMILIES['500'], fontSize: 10.5 },
        // A plain button: Android's ripple has no place on an iPhone-style bar.
        tabBarButton: ({ children, style, onPress, onLongPress, testID, ...rest }) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: rest['aria-selected'] }}
            accessibilityLabel={rest['aria-label']}
            testID={testID}
            onPress={onPress}
            onLongPress={onLongPress}
            style={({ pressed }) => [style, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen name="(home)" options={{ title: 'Home', tabBarIcon: icon(LayoutGrid, true) }} />
      <Tabs.Screen name="(search)" options={{ title: 'Search', tabBarIcon: icon(Search) }} />
      <Tabs.Screen name="(library)" options={{ title: 'Library', tabBarIcon: folderIcon }} />
      {/* Studio is only for accounts that have an artist profile */}
      <Tabs.Screen name="studio" options={{ title: 'Studio', tabBarIcon: icon(AudioLines), href: isArtist ? undefined : null }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon(Settings) }} />
    </Tabs>
  );
}
