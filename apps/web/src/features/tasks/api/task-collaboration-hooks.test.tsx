import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/api/client';
import { useCreateComment } from './task-collaboration-hooks';

vi.mock('@/lib/api/client', () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('task collaboration hooks', () => {
  beforeEach(() => {
    mockedApiRequest.mockReset();
  });

  it('creates comments through the task endpoint', async () => {
    mockedApiRequest.mockResolvedValueOnce({ id: 'comment-1', content: 'Hello' });

    const { result } = renderHook(() => useCreateComment('task-1'), { wrapper });
    result.current.mutate({ content: 'Hello' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiRequest).toHaveBeenCalledWith('/api/tasks/task-1/comments', {
      method: 'POST',
      body: { content: 'Hello' },
    });
  });
});
