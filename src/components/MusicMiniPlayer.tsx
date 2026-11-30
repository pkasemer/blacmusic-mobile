import { Pressable, View } from 'react-native';
import { toggleMusicPlayback } from '@/audio/music/musicEngine';
import type { Playable } from '@/domain/types';
import { useMusicStore } from '@/store/musicStore';
import { radius, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Artwork } from './Artwork';
import { PlayButton } from './PlayButton';
import { SongArtists } from './SongArtists';
import { SWEEPER_TITLE, SweeperArt, SweeperLine } from './Sweeper';
import { Text } from './Text';

function useMusicPhase() {
  const playing = useMusicStore((s) => s.playing);
  const buffering = useMusicStore((s) => s.buffering);
  // A song that is still loading is not "playing" yet, so this is asked first.
  return buffering ? 'buffering' : playing ? 'playing' : 'paused';
}

const openMusicPlayer = () => {
  haptics.light();
  useMusicStore.getState().set({ isFullOpen: true });
};

/** Docked mini player for music and podcasts (Android, and iOS before 26). Tap to open the full player. */
export function MusicMiniPlayer({ item }: { item: Playable }) {
  const { colors } = useTheme();
  const phase = useMusicPhase();
  const sweeping = useMusicStore((s) => s.sweeper !== null);
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 8, backgroundColor: colors.bg }}>
      <Pressable
        onPress={openMusicPlayer}
        accessibilityRole="button"
        accessibilityLabel={`Open player. ${sweeping ? SWEEPER_TITLE : item.title}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 8,
          paddingRight: 12,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceAlt,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        {sweeping ? <SweeperArt size={44} /> : <Artwork id={item.id} logoUrl={item.artworkUrl} size={44} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={1}>
            {sweeping ? SWEEPER_TITLE : item.title}
          </Text>
          {sweeping ? <SweeperLine /> : <SongArtists item={item} />}
        </View>
        <PlayButton phase={phase} size={40} onPress={toggleMusicPlayback} />
      </Pressable>
    </View>
  );
}

/** Content for the iOS 26 tab bar accessory slot (the system draws the capsule). */
export function MusicMiniAccessory({ item, inline }: { item: Playable; inline: boolean }) {
  const phase = useMusicPhase();
  const sweeping = useMusicStore((s) => s.sweeper !== null);
  return (
    <Pressable
      onPress={openMusicPlayer}
      accessibilityRole="button"
      accessibilityLabel={`Open player. ${sweeping ? SWEEPER_TITLE : item.title}`}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: inline ? 8 : 12,
        paddingHorizontal: inline ? 10 : 14,
      }}
    >
      {sweeping ? <SweeperArt size={inline ? 26 : 36} corner={6} /> : <Artwork id={item.id} logoUrl={item.artworkUrl} size={inline ? 26 : 36} />}
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: inline ? 13 : 14, lineHeight: 18 }}>
          {sweeping ? SWEEPER_TITLE : item.title}
        </Text>
        {inline ? null : sweeping ? <SweeperLine /> : <SongArtists item={item} />}
      </View>
      <PlayButton phase={phase} size={inline ? 30 : 36} tone="plain" onPress={toggleMusicPlayback} />
    </Pressable>
  );
}
