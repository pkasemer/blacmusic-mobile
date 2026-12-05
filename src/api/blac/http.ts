import { announceBan } from '@/auth/ban';
import { endForRefusal } from '@/auth/sessionRules';
import { useAuthStore } from '@/store/authStore';
import { useBanStore } from '@/store/banStore';
import { API_URL, PLATFORM_HEADERS } from './config';

/** A failed call to the backend, with the backend's own error code and message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ApiErrorListener = (error: ApiError, path: string) => void;

let errorListener: ApiErrorListener | null = null;

/** Tells one listener about every call the server refused, whichever screen made it. */
export function setApiErrorListener(listener: ApiErrorListener | null) {
  errorListener = listener;
}

const TIMEOUT_MS = 20_000;
/** Refresh the access token a little before it runs out, so a request never starts with a dead one. */
const REFRESH_MARGIN_MS = 30_000;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** Extra request headers, such as `Idempotency-Key`. */
  headers?: Record<string, string>;
  /** Send the sign-in token. Default true. */
  auth?: boolean;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions['query']) {
  if (!API_URL) throw new ApiError(0, 'no_backend', 'The app is not connected to a server.');
  const params = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${API_URL}${path}${params ? `?${params}` : ''}`;
}

let unreachableListener: (() => void) | null = null;

/** Told whenever a request cannot get through at all, so the app can check whether it is offline. */
export function setUnreachableListener(listener: (() => void) | null) {
  unreachableListener = listener;
}

async function send(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  options.signal?.addEventListener('abort', () => controller.abort());
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...PLATFORM_HEADERS,
        ...options.headers,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    unreachableListener?.();
    throw new ApiError(0, 'network', "Can't reach Blac right now. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let code = 'error';
  let message = `Something went wrong (${response.status}).`;
  // "Method not allowed": this server is older than the app and does not have that feature yet.
  if (response.status === 405) {
    code = 'not_supported';
    message = "The server doesn't support that yet. It needs an update, so try again later.";
  }
  let details: Record<string, unknown> | undefined;
  try {
    const json = (await response.json()) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } };
    if (json.error) {
      code = json.error.code ?? code;
      message = json.error.message ?? message;
      details = json.error.details;
    }
  } catch {
    // Not JSON: keep the generic message.
  }
  return new ApiError(response.status, code, message, details);
}

// ---- A banned account ------------------------------------------------------------------------------

/** The team has banned the account: signed out at once, downloads and all, and told where to read why. */
function endBanned(refusal: ApiError) {
  useAuthStore.getState().clear('user');
  announceBan(refusal.details, true);
}

/** The ways of signing in, any of which may be refused to a banned account. */
const SIGN_IN = /^\/v1\/auth\/(register|login|apple|google)/;

let confirming: Promise<void> | null = null;

/**
 * Any call may answer `account_banned`. An older server also says that when only the artist profile is suspended, so
 * the account itself is asked about before anything is done. Calls refused together share one question.
 */
function confirmBan(token: string | null): Promise<void> {
  const session = useAuthStore.getState().refreshToken;
  confirming ??= (async () => {
    const response = await send('/v1/me', {}, token);
    if (response.ok) return;
    const refusal = await toApiError(response);
    if (endForRefusal(refusal.status, refusal.code) === 'user' && useAuthStore.getState().refreshToken === session) endBanned(refusal);
  })()
    // No answer: nobody is signed out on a guess. The next refused call asks again.
    .catch(() => {})
    .finally(() => {
      confirming = null;
    });
  return confirming;
}

// ---- Sign-in tokens -------------------------------------------------------------------------------

interface TokenResponse {
  accessToken: string;
  expiresAt: string;
  refreshToken: string;
}

let refreshing: Promise<string | null> | null = null;

/**
 * Gets a new access token with the refresh token. Refresh tokens are single use, so concurrent callers
 * share one refresh. Returns null (and signs the user out) when the refresh token is no longer valid.
 */
function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const { refreshToken, setSession, clear } = useAuthStore.getState();
    if (!refreshToken) return null;
    let response: Response;
    try {
      response = await send('/v1/auth/refresh', { method: 'POST', body: { refreshToken }, auth: false }, null);
    } catch {
      // Offline: keep the session, the next call will try again.
      return null;
    }
    // Signed out, or signed in afresh, while this was on its way: the answer is about a session that is over.
    const stillThis = () => useAuthStore.getState().refreshToken === refreshToken;
    if (!response.ok) {
      const refusal = await toApiError(response);
      const end = endForRefusal(refusal.status, refusal.code);
      // A refused renewal that says "banned" can only mean the account.
      if (end && stillThis()) {
        if (end === 'user') endBanned(refusal);
        else clear(end);
      }
      return null;
    }
    let data: TokenResponse;
    try {
      data = (await response.json()) as TokenResponse;
    } catch {
      return null; // Not the server's answer (a Wi-Fi sign-in page, say): keep the session.
    }
    if (!data?.refreshToken || !stillThis()) return null;
    setSession({
      accessToken: data.accessToken,
      accessExpiresAt: Date.parse(data.expiresAt),
      refreshToken: data.refreshToken,
    });
    return data.accessToken;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function currentToken(): Promise<string | null> {
  const { accessToken, accessExpiresAt, refreshToken } = useAuthStore.getState();
  if (!refreshToken) return null;
  if (accessToken && accessExpiresAt && accessExpiresAt - Date.now() > REFRESH_MARGIN_MS) return accessToken;
  return (await refreshAccessToken()) ?? accessToken;
}

/** Calls the backend and returns its JSON. Adds the sign-in token and renews it when needed. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth ?? true;
  let token = auth ? await currentToken() : null;
  let response = await send(path, options, token);

  if (response.status === 401 && auth && useAuthStore.getState().refreshToken) {
    token = await refreshAccessToken();
    if (token) response = await send(path, options, token);
  }

  if (!response.ok) {
    const error = await toApiError(response);
    if (auth && endForRefusal(error.status, error.code) === 'user' && useAuthStore.getState().refreshToken) {
      // Asking for the account itself is the question already answered.
      if (path.split('?')[0] === '/v1/me') endBanned(error);
      else await confirmBan(token);
    }
    if (!auth && endForRefusal(error.status, error.code) === 'user' && SIGN_IN.test(path)) announceBan(error.details, false);
    errorListener?.(error, path);
    throw error;
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Stores the tokens from a register or login response. */
export function saveSession(data: TokenResponse & { user?: import('@/store/authStore').AuthUser }) {
  // Whoever gets in is not suspended: the notice about an earlier try goes.
  useBanStore.getState().clear();
  useAuthStore.getState().setSession({
    user: data.user,
    accessToken: data.accessToken,
    accessExpiresAt: Date.parse(data.expiresAt),
    refreshToken: data.refreshToken,
  });
}
