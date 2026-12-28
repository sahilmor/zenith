import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './client';

const authState = vi.hoisted(() => ({
  accessToken: null as string | null,
  refreshToken: null as string | null,
  setSession: vi.fn(),
  clearSession: vi.fn(),
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => authState,
    persist: { rehydrate: () => Promise.resolve() },
  },
}));

const jsonResponse = (body: unknown, init?: ResponseInit): Response =>
  new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });

describe('apiRequest', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    authState.accessToken = null;
    authState.refreshToken = null;
    authState.setSession.mockClear();
    authState.clearSession.mockClear();
  });

  it('treats successful null-data responses as success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Deleted',
          data: null,
          errors: null,
        }),
      ),
    );

    await expect(apiRequest<null>('/api/tasks/task-1', { method: 'DELETE' })).resolves.toBeNull();
  });

  it('shares one refresh between requests that fail at the same time', async () => {
    authState.accessToken = 'expired-token';
    authState.refreshToken = 'refresh-token';
    authState.setSession.mockImplementation((payload: { accessToken: string }) => {
      authState.accessToken = payload.accessToken;
    });
    const ok = (data: unknown) =>
      jsonResponse({ success: true, message: 'OK', data, errors: null });
    const fetchMock = vi.fn((url: string, init: RequestInit) => {
      if (url.endsWith('/api/auth/refresh'))
        return Promise.resolve(ok({ accessToken: 'fresh-token', refreshToken: 'next', user: {} }));
      const fresh = new Headers(init.headers).get('Authorization') === 'Bearer fresh-token';
      return Promise.resolve(
        fresh ? ok('done') : jsonResponse({ success: false, message: 'Expired' }, { status: 401 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      Promise.all([apiRequest('/api/a'), apiRequest('/api/b'), apiRequest('/api/c')]),
    ).resolves.toEqual(['done', 'done', 'done']);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/api/auth/refresh'))).toHaveLength(
      1,
    );
    expect(authState.clearSession).not.toHaveBeenCalled();
  });

  it('stays signed in when the refresh fails because the server is down', async () => {
    authState.accessToken = 'expired-token';
    authState.refreshToken = 'refresh-token';
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          url.endsWith('/api/auth/refresh')
            ? jsonResponse({ success: false, message: 'Unavailable' }, { status: 503 })
            : jsonResponse({ success: false, message: 'Expired' }, { status: 401 }),
        ),
      ),
    );

    await expect(apiRequest('/api/a')).rejects.toThrow('Unavailable');
    expect(authState.clearSession).not.toHaveBeenCalled();
  });

  it('turns a request that takes too long into a clear error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))),
    );

    await expect(apiRequest('/api/auth/login')).rejects.toThrow('took too long');
  });

  describe('when the browser gets no answer', () => {
    const lost = () => Promise.reject(new TypeError('Failed to fetch'));
    const send = () => apiRequest('/api/columns/todo/tasks', { method: 'POST', body: {} });
    const ok = () => jsonResponse({ success: true, message: 'OK', data: 'done', errors: null });
    const sent = (fetchMock: { mock: { calls: unknown[][] } }) =>
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/tasks')).length;

    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('wakes a sleeping server and then sends the request again', async () => {
      let knocks = 0;
      const fetchMock = vi.fn((url: string, init: RequestInit) => {
        if (init.mode === 'no-cors') return Promise.resolve(new Response());
        if (url.endsWith('/health/live'))
          return ++knocks < 3 ? lost() : Promise.resolve(jsonResponse({ uptime: 0.5 }));
        return knocks < 3 ? lost() : Promise.resolve(ok());
      });
      vi.stubGlobal('fetch', fetchMock);

      const both = Promise.all([send(), send()]);
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(both).resolves.toEqual(['done', 'done']);
      expect(knocks).toBe(4);
      expect(sent(fetchMock)).toBe(4);
    });

    it('does not repeat a request that a running server may have had', async () => {
      const fetchMock = vi.fn((url: string) =>
        url.endsWith('/health/live') ? Promise.resolve(jsonResponse({ uptime: 500 })) : lost(),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(send()).rejects.toThrow('Could not reach');
      expect(sent(fetchMock)).toBe(1);
    });

    it('does not repeat it either when the server had just started and answers slowly', async () => {
      const startedAt = performance.now() - 1_000;
      const fetchMock = vi.fn((url: string) => {
        if (!url.endsWith('/health/live')) return lost();
        const answer = jsonResponse({ uptime: (performance.now() - startedAt) / 1000 });
        return new Promise<Response>((resolve) => setTimeout(() => resolve(answer), 5_000));
      });
      vi.stubGlobal('fetch', fetchMock);

      const result = expect(send()).rejects.toThrow('Could not reach');
      await vi.advanceTimersByTimeAsync(20_000);
      await result;
      expect(sent(fetchMock)).toBe(1);
    });

    it('says so at once without a connection', async () => {
      const fetchMock = vi.fn(lost);
      vi.stubGlobal('fetch', fetchMock);

      await expect(send()).rejects.toThrow('Could not reach');
      expect(sent(fetchMock)).toBe(1);
    });
  });
});
