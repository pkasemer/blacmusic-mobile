import { apiRequest } from './http';

export type ReportTarget = 'track' | 'release' | 'artist' | 'user';
export type ReportReason = 'copyright' | 'impersonation' | 'inappropriate' | 'spam' | 'other';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'copyright', label: 'Copyright' },
  { value: 'impersonation', label: 'Pretending to be someone' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
];

/** Tells the Blac team about a song, release, artist or person. 404: it no longer exists; 429: too many today. */
export const sendReport = (targetType: ReportTarget, targetId: string, reason: ReportReason, details?: string) =>
  apiRequest<{ id: string }>('/v1/reports', { method: 'POST', body: { targetType, targetId, reason, ...(details ? { details } : {}) } });
