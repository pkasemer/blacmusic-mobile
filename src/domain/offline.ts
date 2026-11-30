/** What can be played with no connection, and how it is found and grouped. */
import { artistLine } from './artists';
import type { DownloadItem, Playable } from './types';

/** Finished downloads that have not run out, newest first. */
export function offlineItems(downloads: Record<string, DownloadItem>, now: number): Playable[] {
  return Object.values(downloads)
    .filter((d) => d.state === 'done' && !!d.localUri && (d.expiresAt === null || d.expiresAt >= now))
    .sort((a, b) => b.addedAt - a.addedAt)
    .map((d) => d.item);
}

export interface DownloadGroup {
  key: string;
  title: string;
  /** "3 songs", or the artist and the count. */
  detail: string;
  /** An item whose cover stands for the group. */
  cover: Playable;
  items: Playable[];
}

const counted = (items: Playable[]) => {
  const word = items.every((i) => i.kind === 'track') ? 'song' : items.every((i) => i.kind !== 'track') ? 'episode' : 'item';
  return `${items.length} ${word}${items.length === 1 ? '' : 's'}`;
};

function grouped(items: Playable[], keyOf: (item: Playable) => string) {
  const groups = new Map<string, Playable[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups];
}

const byTitle = (a: DownloadGroup, b: DownloadGroup) => a.title.localeCompare(b.title);

/** By the song's own artist (not those featured), or the podcast for episodes. A to Z. */
export function groupByArtist(items: Playable[]): DownloadGroup[] {
  return grouped(items, (i) => (i.kind === 'track' ? `a:${i.artistId || i.artistName}` : `p:${i.podcastId}`))
    .map(([key, list]) => ({
      key,
      title: list[0].kind === 'track' ? list[0].artistName : list[0].podcastTitle,
      detail: counted(list),
      cover: list[0],
      items: list,
    }))
    .sort(byTitle);
}

/**
 * By release: the album, EP or single a song is on (a song with none stands alone), or the podcast. A to Z. `items` come
 * newest first, so inside a release they are turned round: downloading a whole release saves its songs in order.
 */
export function groupByRelease(items: Playable[]): DownloadGroup[] {
  return grouped(items, (i) => (i.kind === 'track' ? `r:${i.releaseId || i.albumTitle || i.id}` : `p:${i.podcastId}`))
    .map(([key, list]) => {
      const first = list[0];
      const ordered = [...list].reverse();
      return {
        key,
        title: first.kind === 'track' ? (first.albumTitle ?? first.title) : first.podcastTitle,
        detail: first.kind === 'track' ? `${first.artistName} · ${counted(list)}` : counted(list),
        cover: first,
        items: ordered,
      };
    })
    .sort(byTitle);
}

/** Lower case, with accents taken off, so "Beyonce" finds "Beyoncé". */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Downloads matching every word typed, in the title, any artist on it, the release or the podcast. */
export function searchDownloads(items: Playable[], query: string): Playable[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((item) => {
    const text = plain([item.title, artistLine(item), item.kind === 'track' ? (item.albumTitle ?? '') : ''].join(' '));
    return words.every((word) => text.includes(word));
  });
}
