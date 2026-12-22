import { beforeEach, describe, expect, it, vi } from 'vitest';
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
          timestamp: new Date().toISOString(),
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
      jsonResponse({ success: true, message: 'OK', data, errors: null, timestamp: '' });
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
});
