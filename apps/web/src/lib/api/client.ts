import { env } from '@/lib/env';
import { useAuthStore } from '@/stores/auth-store';
import type { ApiEnvelope, ApiErrorDetails, AuthPayload } from './types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly errors: unknown[] | null;

  public constructor(details: ApiErrorDetails) {
    super(details.message);
    this.status = details.status;
    this.errors = details.errors;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

const apiBaseUrl = env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

const buildApiUrl = (path: string): string => {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiBaseUrl}${normalizedPath}`;
};

const parseEnvelope = async <TData>(response: Response): Promise<ApiEnvelope<TData>> => {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const message = (await response.text()) || response.statusText || 'Request failed';
    return {
      success: response.ok,
      message,
      data: null,
      errors: null,
    };
  }
  return (await response.json()) as ApiEnvelope<TData>;
};

/** Sent with every request and returned in its live updates, so a tab knows its own changes. */
export const tabId = Math.random().toString(36).slice(2);

const buildHeaders = (options: RequestOptions): Headers => {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body !== undefined)
    headers.set('Content-Type', 'application/json');
  headers.set('x-tab-id', tabId);
  const token = useAuthStore.getState().accessToken;
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  return headers;
};

// Long enough for a sleeping server to wake up (Render's free plan takes up to about a minute).
// ponytail: one limit for every request; give uploads their own if they come back.
const requestTimeoutMs = 90_000;

const isTimeout = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'TimeoutError';

const knock = async (): Promise<number> => {
  const url = buildApiUrl('/health/live');
  const signal = AbortSignal.timeout(requestTimeoutMs);
  // Counted from before the question, so a slow answer makes the start look earlier, never later.
  const askStart = async (): Promise<number> => {
    const askedAt = performance.now();
    const { uptime } = (await (await fetch(url, { signal })).json()) as { uptime: number };
    return askedAt - uptime * 1000;
  };
  for (;;) {
    // Fails only without a connection: this mode takes any answer, even Render's own error page.
    await fetch(url, { mode: 'no-cors', signal });
    try {
      // Render may have held the first answer until the server was awake. The second is quick.
      await askStart();
      return await askStart();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    }
  }
};

let waking: Promise<number> | null = null;

/**
 * Waits until the server answers, and says when it started, on the clock of `performance.now()`.
 * Render turns the first request to a sleeping server away at once, and starts the server only when
 * another one follows within seconds. To the browser that looks the same as a lost connection.
 */
const waitForServer = (): Promise<number> => {
  waking ??= knock().finally(() => {
    waking = null;
  });
  return waking;
};

/** fetch that wakes a sleeping server, and gives up after a while so no button spins forever. */
const send = async (url: string, init: RequestInit): Promise<Response> => {
  const sentAt = performance.now();
  const request = { ...init, signal: AbortSignal.timeout(requestTimeoutMs) };
  try {
    try {
      return await fetch(url, request);
    } catch (error) {
      if (isTimeout(error)) throw error;
      // Sent again only if the server started later, so it never does the same thing twice.
      if ((await waitForServer()) > sentAt) return await fetch(url, request);
      throw error;
    }
  } catch (error) {
    throw new ApiError({
      message: isTimeout(error)
        ? 'The server took too long to answer. It may be waking up, so try again in a moment.'
        : 'Could not reach the server. Check your connection and try again.',
      status: 0,
      errors: null,
    });
  }
};

/** Starts waking the server while someone is still typing. */
export const wakeServer = (): void => {
  void waitForServer().catch(() => undefined);
};

const runRefresh = async (failedToken: string | null): Promise<boolean> => {
  // Another tab may have refreshed while this one waited; its new tokens are then in storage.
  await useAuthStore.persist.rehydrate();
  const { accessToken, refreshToken } = useAuthStore.getState();
  if (accessToken && accessToken !== failedToken) return true;
  if (!refreshToken) return false;
  const response = await send(buildApiUrl('/api/auth/refresh'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  const envelope = await parseEnvelope<AuthPayload>(response);
  // A server or rate-limit error says nothing about the session, so do not sign out over it.
  if (response.status >= 500 || response.status === 429)
    throw new ApiError({ message: envelope.message, status: response.status, errors: null });
  if (!response.ok || !envelope.success || !envelope.data) return false;
  useAuthStore.getState().setSession(envelope.data);
  return true;
};

let refreshing: Promise<boolean> | null = null;

/**
 * Gets a new access token after `failedToken` was turned down. A refresh token works only once,
 * so this tab shares one refresh between its requests, and the lock makes other tabs wait for it.
 */
export const refreshSession = (failedToken: string | null): Promise<boolean> => {
  const run = async (): Promise<boolean> =>
    typeof navigator !== 'undefined' && navigator.locks
      ? await navigator.locks.request('pm-auth-refresh', () => runRefresh(failedToken))
      : runRefresh(failedToken);
  const pending =
    refreshing ??
    run().finally(() => {
      refreshing = null;
    });
  refreshing = pending;
  return pending;
};

export const apiRequest = async <TData>(
  path: string,
  options: RequestOptions = {},
): Promise<TData> => {
  const execute = async (): Promise<Response> => {
    const { body, skipAuthRefresh, ...requestOptions } = options;
    void skipAuthRefresh;
    const init: RequestInit = {
      ...requestOptions,
      credentials: 'include',
      headers: buildHeaders(options),
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    return send(buildApiUrl(path), init);
  };

  const sentToken = useAuthStore.getState().accessToken;
  let response = await execute();
  if (response.status === 401 && !options.skipAuthRefresh) {
    const refreshed = await refreshSession(sentToken);
    if (refreshed) response = await execute();
    else useAuthStore.getState().clearSession();
  }

  const envelope = await parseEnvelope<TData>(response);
  if (!response.ok || !envelope.success) {
    throw new ApiError({
      message: envelope.message || 'Request failed',
      status: response.status,
      errors: envelope.errors,
    });
  }
  return envelope.data as TData;
};

export const apiMutation = <TData, TVariables>(path: string, body: TVariables): Promise<TData> =>
  apiRequest<TData>(path, { method: 'POST', body });
