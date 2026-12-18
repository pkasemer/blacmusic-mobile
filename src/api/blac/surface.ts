import { useQuery } from '@tanstack/react-query';
import { USES_BACKEND } from './config';
import { ApiError, apiRequest } from './http';

/** Where a banner, hero or pin leads. `release` opens as an album; only pins can be a single `track`. */
export interface SurfaceTarget {
  targetType: 'release' | 'artist' | 'playlist' | 'track';
  targetId: string;
  title: string;
  imageUrl: string;
  /** For a track. */
  artistName?: string;
  releaseId?: string;
}

export interface Banner {
  id: string;
  title: string;
  body: string;
  /** "" (nothing), album, artist, playlist or track. */
  type: string;
  linkId: string;
  imageUrl: string;
}

export interface Hero {
  id: string | number;
  title: string;
  subtitle: string;
  imageUrl: string;
  target: SurfaceTarget;
}

export interface Pin {
  id: string;
  position: number;
  target: SurfaceTarget;
}

export interface Surface {
  hero: Hero | null;
  pins: Record<string, Pin[]>;
}

const missing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 405);

/** Where a banner can be shown. Each has its own banner, set by the team. */
export type BannerSlot = 'home' | 'search';

/** The team's banner for one place in the app, or none. */
export const useBanner = (slot: BannerSlot) =>
  useQuery({
    queryKey: ['home', 'banner', slot],
    enabled: USES_BACKEND,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Banner | null> => {
      try {
        const data = await apiRequest<{ banner: Banner | null }>('/v1/banners/active', { query: { slot } });
        return data.banner ?? null;
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    },
  });

/** The team's hero and pinned releases, artists and playlists for Home. */
export const useHomeSurface = () =>
  useQuery({
    queryKey: ['home', 'surface'],
    enabled: USES_BACKEND,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Surface> => {
      try {
        const data = await apiRequest<Partial<Surface>>('/v1/home/surface');
        return { hero: data.hero ?? null, pins: data.pins ?? {} };
      } catch (error) {
        if (missing(error)) return { hero: null, pins: {} };
        throw error;
      }
    },
  });

/** The page a target opens, or null for one the app can't open. */
export function pageForTarget(type: string, id: string) {
  if (!id) return null;
  switch (type) {
    case 'release':
    case 'album':
      return { pathname: '/album/[id]', params: { id } } as const;
    case 'artist':
      return { pathname: '/artist/[id]', params: { id } } as const;
    case 'playlist':
      return { pathname: '/playlist/[id]', params: { id } } as const;
    case 'track':
      return { pathname: '/track/[id]', params: { id } } as const;
    default:
      return null;
  }
}
