import { Stack } from 'expo-router';
import { useTheme } from '@/theme';
import { backButtonOptions } from '@/theme/backButton';
import { HEADER_TITLE_STYLE } from '@/theme/fonts';

/** Pages that open on top of a tab's own screen. They live inside the tab, so the tab bar and mini player stay. */
const DETAIL_PAGES = ['artist/[id]', 'album/[id]', 'track/[id]', 'podcast/[id]', 'playlist/[id]', 'more/[list]', 'mix/[id]', 'discography/[id]', 'collection/[id]'];

/** What each screen is called, including in the list shown when the back button is held down. */
const TITLES: Record<string, string> = {
  index: 'Home',
  search: 'Search',
  library: 'Library',
  'artist/[id]': 'Artist',
  'album/[id]': 'Album',
  'track/[id]': 'Song',
  'podcast/[id]': 'Podcast',
  'playlist/[id]': 'Playlist',
  'mix/[id]': 'Mix',
  'discography/[id]': 'Discography',
  'collection/[id]': 'Library',
  inbox: 'Inbox',
};
const ARTWORK_PAGES = ['artist/[id]', 'album/[id]', 'track/[id]', 'playlist/[id]', 'mix/[id]', 'collection/[id]'];

/** Two "More" pages are the same only if they list the same thing for the same artist, album or group. */
const moreListId = (_name: string, params: Record<string, unknown>) => `more/${String(params.list)}/${String(params.ref ?? '')}`;

/** The Library's lists share one page file, each a page of its own. */
const collectionId = (_name: string, params: Record<string, unknown>) => `collection/${String(params.id)}`;

/**
 * A page opened from outside (a shared link) still has its tab's own screen underneath, with a way back to it.
 */
export const unstable_settings = {
  anchor: 'index',
  search: { anchor: 'search' },
  library: { anchor: 'library' },
};

/**
 * One navigation stack per tab (Home, Search, Library). The artist, album, track and podcast pages are shared:
 * this file is used by all three tabs, and each stack starts on its own main screen (`index`, `search` or
 * `library`), because fixed screens come before `[id]` pages. Pushing a page here keeps the native tab bar and
 * the mini player visible under it.
 */
export default function TabStackLayout({ segment }: { segment?: string }) {
  const { colors, isDark } = useTheme();
  // Which tab this copy of the layout belongs to, and so which screen it starts on.
  const main = segment === '(search)' ? 'search' : segment === '(library)' ? 'library' : 'index';

  return (
    <Stack
      screenOptions={({ route }) => ({
        // Home, Search and Library draw their own titles; only the detail pages have a navigation header
        // (a back button over their colour).
        headerShown: DETAIL_PAGES.includes(route.name) || route.name === 'inbox',
        // Just the back arrow, with no "Back" or previous-screen text next to it.
        headerBackButtonDisplayMode: 'minimal',
        headerTitleStyle: HEADER_TITLE_STYLE,
        // Centred on Android too, as on iPhone.
        headerTitleAlign: 'center',
        ...backButtonOptions,
        contentStyle: { backgroundColor: colors.bg },
        // The native header draws with the system's light colours unless told otherwise.
        headerUserInterfaceStyle: isDark ? 'dark' : 'light',
        // Every screen needs a proper name: the header and the list under a held back button print the route's own name
        // ("album/[id]", "index") otherwise.
        title: route.name === 'more/[list]' ? ((route.params as { title?: string } | undefined)?.title ?? 'More') : (TITLES[route.name] ?? ''),
        // The pages with artwork draw their name themselves, so their header stays blank.
        ...(ARTWORK_PAGES.includes(route.name) ? { headerTitle: '' } : null),
      })}
    >
      {/* Named first, so it stays the screen the tab starts on. */}
      <Stack.Screen name={main} />
      {/* One copy of each page: opening one that is already open brings it forward instead of stacking another. */}
      {DETAIL_PAGES.map((name) => (
        <Stack.Screen key={name} name={name} dangerouslySingular={name === 'more/[list]' ? moreListId : name === 'collection/[id]' ? collectionId : true} />
      ))}
      {/* The inbox belongs to Home alone (a file in the Home group): the other tabs have no such page, so it can't open in their stacks. */}
      {main === 'index' ? <Stack.Screen name="inbox" dangerouslySingular /> : null}
    </Stack>
  );
}
