import { useQuery } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { USES_BACKEND } from './config';
import { ApiError, apiRequest } from './http';

const KEY = ['artist-mutes'] as const;

/** The artists whose new-music alerts the listener turned off while still following them. */
export const useMutedArtists = () =>
  useQuery({
    queryKey: KEY,
    enabled: USES_BACKEND,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const data = await apiRequest<{ artistIds?: string[]; artists?: { id: string }[]; mutes?: { artistId?: string; id?: string }[] }>('/v1/me/artist-mutes');
        const ids = data.artistIds ?? data.artists?.map((a) => a.id) ?? data.mutes?.map((m) => m.artistId ?? m.id ?? '') ?? [];
        return new Set(ids.filter(Boolean));
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return new Set<string>();
        throw error;
      }
    },
  });

/** Mutes or unmutes one artist's new-music alerts; the change shows at once and goes back if the server refuses. */
export async function setArtistMuted(artistId: string, muted: boolean): Promise<void> {
  const before = queryClient.getQueryData<Set<string>>(KEY);
  const next = new Set(before);
  if (muted) next.add(artistId);
  else next.delete(artistId);
  queryClient.setQueryData(KEY, next);
  try {
    await apiRequest<void>(`/v1/artists/${encodeURIComponent(artistId)}/mute`, { method: muted ? 'PUT' : 'DELETE' });
  } catch (error) {
    queryClient.setQueryData(KEY, before);
    throw error;
  }
}
