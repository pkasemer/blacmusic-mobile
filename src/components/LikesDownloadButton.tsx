/** The download button beside Play and Shuffle on the likes: saves them all, and from then on each new like. */
import { ActivityIndicator, Pressable } from 'react-native';
import { CircleCheck, Download } from 'lucide-react-native';
import type { Playable } from '@/domain/types';
import { cancelDownload, downloadBlockReason, downloadItem } from '@/offline/downloads';
import { likesOwner } from '@/offline/likesDownload';
import { useAuthStore } from '@/store/authStore';
import { useDownloadStore } from '@/store/downloadStore';
import { useLikesDownloadStore } from '@/store/likesDownloadStore';
import { showToast } from '@/store/toastStore';
import { useTheme } from '@/theme';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';

export function LikesDownloadButton({ items }: { items: Playable[] }) {
  const { colors } = useTheme();
  const owner = likesOwner(useAuthStore((s) => s.user?.id));
  const on = useLikesDownloadStore((s) => s.on && s.ownerId === owner);
  const downloads = useDownloadStore((s) => s.items);
  const eligible = items.filter((item) => !downloadBlockReason(item));
  const busy = on && eligible.some((item) => downloads[item.id]?.state === 'queued' || downloads[item.id]?.state === 'downloading');
  const missing = eligible.filter((item) => !downloads[item.id] || downloads[item.id].state === 'failed');
  const allSaved = on && eligible.length > 0 && eligible.every((item) => downloads[item.id]?.state === 'done');

  const turnOn = () => {
    haptics.medium();
    useLikesDownloadStore.getState().start(owner, items.map((item) => item.id));
    eligible.forEach(downloadItem);
    const skipped = items.length - eligible.length;
    showToast(skipped > 0 ? `Downloading your likes. ${skipped} can't be downloaded.` : 'Downloading your likes. New ones will download too.');
  };

  const manage = () => {
    haptics.select();
    const stop = () => useLikesDownloadStore.getState().stop();
    Alert.alert('Likes download automatically', 'Songs you like are saved to this phone.', [
      { text: 'Keep on', style: 'cancel' },
      ...(missing.length > 0 ? [{ text: `Download ${missing.length} missing`, onPress: () => missing.forEach(downloadItem) }] : []),
      { text: 'Turn off', onPress: stop },
      {
        text: 'Turn off and remove downloads',
        style: 'destructive' as const,
        onPress: () => {
          stop();
          items.forEach((item) => cancelDownload(item.id));
        },
      },
    ]);
  };

  return (
    <Pressable
      onPress={on ? manage : turnOn}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? 'Likes download automatically. Change' : 'Download all likes, and new ones from now on'}
      style={({ pressed }) => ({
        width: 50,
        height: 50,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        borderCurve: 'continuous',
        backgroundColor: on ? colors.primarySoft : colors.surfaceAlt,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : allSaved ? (
        <CircleCheck size={20} color={colors.accent} />
      ) : (
        <Download size={19} color={on ? colors.accent : colors.text} />
      )}
    </Pressable>
  );
}
