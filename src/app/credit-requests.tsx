import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { decideCreditLink, useCreditLinks, type CreditLink, type LinkStatus } from '@/api/blac/creditLinks';
import { Artwork } from '@/components/Artwork';
import { ScreenState } from '@/components/ScreenState';
import { useGroupedColors } from '@/components/SettingsList';
import { TrackRowsSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { withStudioGuard } from '@/components/SuspendedStudio';
import { refreshStudio, usePullToRefresh } from '@/hooks/usePullToRefresh';
import { radius, useTheme } from '@/theme';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';
import { Chip } from '@/components/Chip';

const TABS: { value: LinkStatus; label: string }[] = [
  { value: 'pending', label: 'Waiting' },
  { value: 'approved', label: 'Approved' },
  { value: 'declined', label: 'Declined' },
];

const EMPTY: Record<LinkStatus, { title: string; message: string }> = {
  pending: { title: 'Nothing waiting', message: 'When someone features you on a release, you will be asked here before your name links to your profile.' },
  approved: { title: 'Nothing approved yet', message: 'Releases you have agreed to be featured on show here.' },
  declined: { title: 'Nothing declined', message: 'Requests you turn down show here.' },
};

const when = (iso: string | null) => {
  const time = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(time) ? '' : new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

function Request({ link }: { link: CreditLink }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const what = link.track ? `“${link.track.title}” on ${link.release.title}` : link.release.title;

  const decide = async (decision: 'approve' | 'decline') => {
    setBusy(true);
    haptics.select();
    try {
      await decideCreditLink(link.id, decision);
      haptics.success();
    } catch {
      haptics.error();
      Alert.alert("Couldn't save your answer", 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const decline = () => {
    haptics.warning();
    Alert.alert(
      link.status === 'approved' ? 'Take your name off?' : 'Decline this?',
      `${link.release.artist.name} will not be able to link you on this release again. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: link.status === 'approved' ? 'Take it off' : 'Decline', style: 'destructive', onPress: () => void decide('decline') },
      ],
    );
  };

  return (
    <View style={{ gap: 14, padding: 14, marginHorizontal: 16, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.surfaceAlt }}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <Artwork id={link.release.id} logoUrl={link.release.coverUrl} size={64} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text variant="headline" numberOfLines={2}>
            {link.release.artist.name} featured you
          </Text>
          <Text variant="body" color="textSecondary" numberOfLines={2}>
            {what}
          </Text>
          <Text variant="caption" color="textTertiary">
            {link.status === 'pending' ? `Asked ${when(link.createdAt)}` : `${link.status === 'approved' ? 'Approved' : 'Declined'} ${when(link.decidedAt)}`}
          </Text>
        </View>
      </View>
      {link.status === 'pending' ? (
        <>
          <Text variant="caption" color="textSecondary">
            Until you approve, your name shows as typed text only: it does not open your profile, and the song does not appear on it.
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => void decide('approve')}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 12, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: busy ? 0.5 : pressed ? 0.8 : 1 })}
            >
              <Text variant="bodyStrong" color="onPrimary">
                Approve
              </Text>
            </Pressable>
            <Pressable
              onPress={decline}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 12, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, opacity: busy ? 0.5 : pressed ? 0.7 : 1 })}
            >
              <Text variant="bodyStrong">Decline</Text>
            </Pressable>
          </View>
        </>
      ) : link.status === 'approved' ? (
        <Pressable onPress={decline} disabled={busy} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', opacity: busy ? 0.5 : 1 }}>
          <Text variant="bodyStrong" color="danger">
            Take my name off
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Who has featured this artist, waiting for the artist's say before the name links to their profile. */
function CreditRequestsScreen() {
  const insets = useSafeAreaInsets();
  const g = useGroupedColors();
  const [tab, setTab] = useState<LinkStatus>('pending');
  const query = useCreditLinks(tab);
  const refreshControl = usePullToRefresh(() => refreshStudio());
  const links = query.data?.links ?? [];
  return (
    <ScrollView
      style={{ backgroundColor: g.page }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 40, gap: 14 }}
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
        {TABS.map(({ value, label }) => (
          <Chip key={value} label={label} selected={tab === value} onPress={() => setTab(value)} />
        ))}
      </View>
      {query.isLoading ? (
        <TrackRowsSkeleton count={3} />
      ) : query.isError ? (
        <ScreenState kind="error" title="Can't load your requests" message="Check your connection and try again." actionLabel="Try again" onAction={() => void query.refetch()} />
      ) : links.length === 0 ? (
        <ScreenState kind="empty" title={EMPTY[tab].title} message={EMPTY[tab].message} />
      ) : (
        links.map((link) => <Request key={link.id} link={link} />)
      )}
    </ScrollView>
  );
}

export default withStudioGuard(CreditRequestsScreen);
