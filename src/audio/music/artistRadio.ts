/** Artist radio: every song the artist has released, in a fresh random order each time. */
import { blacApi } from '@/api/blac';
import { musicKeys } from '@/api/blac/queries';
import { queryClient } from '@/api/queryClient';
import { eachSongOnce } from '@/domain/discography';
import type { Artist, Track } from '@/domain/types';
import { showToast } from '@/store/toastStore';
import { Alert } from '@/utils/alert';
import { playRadio } from './musicEngine';

/** Releases looked up at the same time. */
const AT_ONCE = 5;
const KEPT_MS = 5 * 60 * 1000;

/** The songs of all the artist's releases. Releases that cannot be read are left out; if none can, it fails. */
async function everySong(artistId: string): Promise<Track[]> {
  const releases = await queryClient.fetchQuery({ queryKey: ['music', 'discography', artistId], queryFn: () => blacApi.getDiscography(artistId), staleTime: KEPT_MS });
  const lists: Track[][] = [];
  let failed: unknown = null;
  for (let i = 0; i < releases.length; i += AT_ONCE) {
    const found = await Promise.allSettled(
      releases.slice(i, i + AT_ONCE).map((r) => queryClient.fetchQuery({ queryKey: musicKeys.album(r.id), queryFn: () => blacApi.getAlbum(r.id), staleTime: KEPT_MS })),
    );
    for (const result of found) {
      if (result.status === 'rejected') failed = result.reason;
      else if (result.value) lists.push(result.value.tracks);
    }
  }
  if (lists.length === 0 && failed) throw failed;
  return eachSongOnce(lists);
}

export async function startArtistRadio(artist: Pick<Artist, 'id' | 'name'>): Promise<void> {
  try {
    const songs = await everySong(artist.id);
    if (songs.length === 0) {
      Alert.alert('Nothing to play yet', `${artist.name} has no songs out yet.`);
      return;
    }
    if (playRadio(songs, { type: 'artist', id: artist.id, name: artist.name, radio: true })) {
      showToast(`${artist.name} radio: ${songs.length} ${songs.length === 1 ? 'song' : 'songs'}, shuffled`);
    }
  } catch {
    Alert.alert("Can't start the radio", 'Check your connection and try again.');
  }
}
