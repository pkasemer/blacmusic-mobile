import type { DownloadItem } from '@/domain/types';
import { Alert } from '@/utils/alert';
import { haptics } from '@/utils/haptics';
import { cancelDownload } from './downloads';

/** Asks before a download is thrown away: a stray tap must not delete what was saved. */
export function confirmRemoveDownload(entry: DownloadItem) {
  haptics.warning();
  const saved = entry.state === 'done';
  const running = entry.state === 'queued' || entry.state === 'downloading';
  Alert.alert(
    saved ? 'Remove this download?' : running ? 'Stop this download?' : 'Remove from downloads?',
    saved ? `“${entry.item.title}” will be deleted from this phone. It stays on Blac, to play online or download again.` : `“${entry.item.title}” will not be saved on this phone.`,
    [
      { text: 'Keep', style: 'cancel' },
      { text: running ? 'Stop' : 'Remove', style: 'destructive', onPress: () => cancelDownload(entry.id) },
    ],
  );
}
