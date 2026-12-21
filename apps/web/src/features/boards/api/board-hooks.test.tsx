import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { apiRequest } from '@/lib/api/client';
import { useCreateColumn, useProjectBoard } from './board-hooks';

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

describe('board hooks', () => {
  beforeEach(() => mockedApiRequest.mockReset());

  it('loads the board of a project', async () => {
    mockedApiRequest.mockResolvedValueOnce({ id: 'board-1' });

    const { result } = renderHook(() => useProjectBoard('project-1'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiRequest).toHaveBeenCalledWith('/api/projects/project-1/board');
  });

  it('creates columns', async () => {
    mockedApiRequest.mockResolvedValueOnce({ id: 'column-1', name: 'QA' });

    const { result } = renderHook(() => useCreateColumn('board-1'), { wrapper });
    result.current.mutate({ name: 'QA', color: '#a855f7', limit: 2 });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiRequest).toHaveBeenCalledWith('/api/boards/board-1/columns', {
      method: 'POST',
      body: { name: 'QA', color: '#a855f7', limit: 2 },
    });
  });
});
