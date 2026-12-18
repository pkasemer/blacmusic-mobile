import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { queryClient } from '@/api/queryClient';
import { USES_BACKEND } from './config';
import { ApiError, apiRequest } from './http';

/** A message from Blac (an announcement, or new music from an artist the listener follows). */
export interface InboxMessage {
  id: string;
  kind: 'announcement' | 'new_music';
  title: string;
  body: string;
  /** What it links to: "release", "artist" or "playlist", with the id in `linkId`. */
  type: string | null;
  linkId: string | null;
  imageUrl: string | null;
  createdAt: string;
  read: boolean;
}

interface Page {
  messages: InboxMessage[];
  unread: number;
  nextBefore: string | null;
}

const PAGE = 30;
const KEY = ['inbox'] as const;

async function load(before: string | null, limit: number): Promise<Page> {
  try {
    const data = await apiRequest<Partial<Page>>('/v1/me/inbox', { query: { limit, ...(before ? { before } : {}) } });
    return { messages: data.messages ?? [], unread: data.unread ?? 0, nextBefore: data.nextBefore ?? null };
  } catch (error) {
    // A server without an inbox has nothing in it.
    if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return { messages: [], unread: 0, nextBefore: null };
    throw error;
  }
}

/** The messages, newest first, a page at a time. */
export const useInbox = () =>
  useInfiniteQuery({
    queryKey: [...KEY, 'list'],
    queryFn: ({ pageParam }) => load(pageParam, PAGE),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    staleTime: 30_000,
  });

/** How many messages are unread, for the badge. Zero until known. */
export const useUnreadMessages = () =>
  useQuery({ queryKey: [...KEY, 'unread'], queryFn: () => load(null, 1), staleTime: 60_000, enabled: USES_BACKEND, select: (page) => page.unread }).data ?? 0;

/** Re-reads the inbox and the badge (a push arrived, or something changed). */
export const refreshInbox = () => queryClient.invalidateQueries({ queryKey: KEY });

export async function markRead(target: string[] | 'all'): Promise<void> {
  await apiRequest<void>('/v1/me/inbox/read', { method: 'POST', body: target === 'all' ? { all: true } : { ids: target } });
  void refreshInbox();
}

export async function removeMessage(id: string): Promise<void> {
  await apiRequest<void>(`/v1/me/inbox/${encodeURIComponent(id)}`, { method: 'DELETE' });
  void refreshInbox();
}
