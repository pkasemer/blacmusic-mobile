/** What the Library's four lists are called, how they are opened, and the lookups its pages share. */
import { useMemo } from 'react';
import { usePlayables } from '@/api/blac/queries';
import type { Playable } from '@/domain/types';

export type LibrarySection = 'favourites' | 'recent' | 'playlists' | 'downloads';

export const SECTION_TITLES: Record<LibrarySection, string> = { favourites: 'Liked songs', recent: 'Recently played', playlists: 'Your playlists', downloads: 'Downloads' };

export const isSection = (value: string): value is LibrarySection => value in SECTION_TITLES;

/** The page of one of the lists, for `router.push`. */
export const collectionPage = (section: LibrarySection) => ({ pathname: '/collection/[id]' as const, params: { id: section } });

export const countOf = (n: number, items: Playable[]) => {
  const word = items.some((p) => p.kind !== 'track') ? 'item' : 'song';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
};

/** The songs and episodes saved under `ids`, in that order, with whether they are still being looked up. */
export function useSaved(ids: string[]): { items: Playable[]; loading: boolean } {
  const found = usePlayables(ids);
  const items = useMemo(() => {
    const byId = new Map((found.data ?? []).map((p) => [p.id, p]));
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  }, [found.data, ids]);
  return { items, loading: found.isLoading };
}
