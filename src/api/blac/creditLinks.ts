import { useQuery } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { ApiError, apiRequest } from './http';

/**
 * A featured artist's name opens their profile only once they approve. These are the requests that name the signed-in
 * artist: someone (the release's artist, or the Blac team) credited them as featured on a release or a song.
 */
export type LinkStatus = 'pending' | 'approved' | 'declined';

export interface CreditLink {
  id: string;
  status: LinkStatus;
  createdAt: string;
  decidedAt: string | null;
  /** Who decides: the artist who owns the profile, or the team for a profile nobody owns. */
  approver: 'artist' | 'team';
  release: {
    id: string;
    title: string;
    type: string;
    coverUrl: string | null;
    artist: { id: string; name: string; verified?: boolean };
  };
  /** The song it is for, or `null` for the whole release. */
  track: { id: string; title: string } | null;
}

interface Wire {
  id: string;
  status: LinkStatus;
  createdAt: string;
  decidedAt?: string | null;
  approver?: 'artist' | 'team';
  release: { id: string; title: string; type?: string; coverUrl?: string | null; artist: { id: string; name: string; verified?: boolean } };
  track?: { id: string; title: string } | null;
}

const keyFor = (status: LinkStatus) => ['studio', 'credit-links', status] as const;

async function load(status: LinkStatus): Promise<{ links: CreditLink[]; pending: number }> {
  try {
    const data = await apiRequest<{ links: Wire[]; pending?: number }>('/v1/me/credit-links', { query: { status } });
    return {
      links: data.links.map((l) => ({
        id: l.id,
        status: l.status,
        createdAt: l.createdAt,
        decidedAt: l.decidedAt ?? null,
        approver: l.approver ?? 'artist',
        release: { ...l.release, type: l.release.type ?? 'single', coverUrl: l.release.coverUrl ?? null },
        track: l.track ?? null,
      })),
      pending: data.pending ?? (status === 'pending' ? data.links.length : 0),
    };
  } catch (error) {
    // A server without this yet has nobody waiting.
    if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return { links: [], pending: 0 };
    throw error;
  }
}

export const useCreditLinks = (status: LinkStatus) => useQuery({ queryKey: keyFor(status), queryFn: () => load(status), staleTime: 30_000 });

/** How many requests are waiting for the artist, for a badge. Zero until known. */
export const useWaitingCreditLinks = (enabled: boolean) =>
  useQuery({ queryKey: keyFor('pending'), queryFn: () => load('pending'), staleTime: 30_000, enabled, select: (data) => data.pending }).data ?? 0;

/** Approves or declines a request. Declining also unlinks one that was approved, and is final. */
export async function decideCreditLink(id: string, decision: 'approve' | 'decline'): Promise<void> {
  await apiRequest<void>(`/v1/me/credit-links/${encodeURIComponent(id)}/${decision}`, { method: 'POST' });
  // The lists, and the credits' own "waiting for approval" notes.
  void queryClient.invalidateQueries({ queryKey: ['studio', 'credit-links'] });
  void queryClient.invalidateQueries({ queryKey: ['music', 'credits'] });
}
