/** Where the sound goes and when it stops: the player's own section of its "…" menu. */
import { View } from 'react-native';
import { Airplay, Moon } from 'lucide-react-native';
import { formatCountdown, useSleepRemaining } from '@/audio/sleepTimer';
import { useTheme } from '@/theme';
import { AirPlayOverlay, hasAirPlay } from './AirPlayButton';
import { MenuGroup, MenuRow } from './Menu';

export function PlayerOutputGroup({ onSleepTimer }: { onSleepTimer: () => void }) {
  const { colors } = useTheme();
  const remaining = useSleepRemaining();
  return (
    <MenuGroup>
      {hasAirPlay ? (
        <View>
          <MenuRow icon={<Airplay size={20} color={colors.text} />} label="AirPlay" value="Speakers and TVs" onPress={() => {}} />
          {/* Only Apple's own button can open its list, so it lies unseen over the whole row */}
          <AirPlayOverlay />
        </View>
      ) : null}
      <MenuRow
        icon={<Moon size={20} color={remaining !== null ? colors.accent : colors.text} />}
        label="Sleep timer"
        value={remaining !== null ? formatCountdown(remaining) : 'Off'}
        opens
        onPress={onSleepTimer}
      />
    </MenuGroup>
  );
}
