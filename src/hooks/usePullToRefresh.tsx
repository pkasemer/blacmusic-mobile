import { useCallback, useState } from 'react';
import { Platform, RefreshControl } from 'react-native';
import { queryClient } from '@/api/queryClient';
import { useRefreshStore } from '@/store/refreshStore';
import { haptics } from '@/utils/haptics';

/** Re-fetches every music list (Home shelves, search, podcasts, saved items) from the server. */
export const refreshMusic = () => Promise.all([queryClient.refetchQueries({ queryKey: ['music'] }), queryClient.refetchQueries({ queryKey: ['home'] }), queryClient.refetchQueries({ queryKey: ['inbox'] })]);

/** Re-fetches the artist's Studio lists, quota and profile. */
export const refreshStudio = () => queryClient.refetchQueries({ queryKey: ['studio'] });

const MIN_SPIN_MS = 450;

/**
 * Pull-to-refresh for a scroll view: `<FlatList refreshControl={usePullToRefresh(load)} />`.
 * The spinner stays until `load` finishes (and at least a moment, so quick refreshes do not flicker).
 * A failed refresh just stops the spinner; each screen already shows its own error state.
 */
export function usePullToRefresh(load: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    haptics.light();
    setRefreshing(true);
    useRefreshStore.getState().began();
    try {
      await Promise.all([load(), new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS))]);
    } catch {
      // keep what is on screen
    } finally {
      useRefreshStore.getState().ended();
      setRefreshing(false);
    }
  }, [load]);

  // The pull is the system's; its spinner is not seen (`RefreshLogo` spins in its place). Android's cannot be made
  // clear all the way, so it is also put far above the screen.
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor="transparent"
      colors={['transparent']}
      progressBackgroundColor="transparent"
      progressViewOffset={Platform.OS === 'android' ? -400 : undefined}
    />
  );
}
