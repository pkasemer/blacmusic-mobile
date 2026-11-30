/**
 * How the sweeper looks in the player: Blac Music's own mark and name where the song's would be, and how far it is.
 * The progress bar cannot be touched.
 */
import { Image, View } from 'react-native';
import { formatTime } from '@/audio/music/queue';
import { useMusicStore } from '@/store/musicStore';
import { useTheme } from '@/theme';
import { Text } from './Text';

export const SWEEPER_TITLE = 'Blac Music';
export const SWEEPER_LINE = 'Your music carries on in a moment';

/** The mark on black, in place of a cover. */
export function SweeperArt({ size, corner = 8 }: { size: number; corner?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: corner, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Image source={require('../../assets/splash-icon.png')} style={{ width: size * 0.64, height: size * 0.64 }} resizeMode="contain" />
    </View>
  );
}

function useSweeperProgress() {
  const positionSec = useMusicStore((s) => s.sweeper?.positionSec ?? 0);
  const durationSec = useMusicStore((s) => s.sweeper?.durationSec ?? 0);
  return { positionSec, durationSec, fraction: durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0 };
}

/** The full player's bar, laid out like the song's, with nothing to drag. */
export function SweeperBar({ trackColor, fillColor }: { trackColor: string; fillColor: string }) {
  const { positionSec, durationSec, fraction } = useSweeperProgress();
  const left = Math.max(0, durationSec - positionSec);
  return (
    <View style={{ alignSelf: 'stretch' }} accessible accessibilityRole="progressbar" accessibilityLabel={`${SWEEPER_TITLE}, ${formatTime(left)} left`}>
      <View style={{ height: 36, justifyContent: 'center' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: trackColor, overflow: 'hidden' }}>
          <View style={{ height: '100%', width: `${fraction * 100}%`, backgroundColor: fillColor }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: -2 }}>
        <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
          {formatTime(positionSec)}
        </Text>
        <Text variant="caption" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
          -{formatTime(left)}
        </Text>
      </View>
    </View>
  );
}

/** A thin line under the mini player's words. */
export function SweeperLine() {
  const { colors } = useTheme();
  const { fraction } = useSweeperProgress();
  return (
    <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.borderStrong, overflow: 'hidden', marginTop: 3 }}>
      <View style={{ height: '100%', width: `${fraction * 100}%`, backgroundColor: colors.text }} />
    </View>
  );
}
