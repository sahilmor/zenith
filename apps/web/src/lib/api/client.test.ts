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
});
