import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { apiRequest } from '@/lib/api/client';
import { useProject } from '@/features/projects/api/project-hooks';
import { taskKeys, useBoardTasks } from '@/features/tasks/api/task-hooks';
import { useColumns, useCreateColumn, useProjectBoard } from './board-hooks';

vi.mock('@/lib/api/client', () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

let queryClient: QueryClient;

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('board hooks', () => {
  beforeEach(() => {
    mockedApiRequest.mockReset();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 60_000 },
        mutations: { retry: false },
      },
    });
  });

  const answer = {
    id: 'board-1',
    project: { id: 'project-1', name: 'Web' },
    columns: [{ id: 'todo', name: 'Todo' }],
    tasks: [{ id: 'task-1', columnId: 'todo' }],
  };
  const openBoard = () =>
    renderHook(
      () => {
        const board = useProjectBoard('project-1');
        const project = useProject('project-1', board.isFetched);
        const columns = useColumns(board.data?.id);
        const tasks = useBoardTasks(columns.data?.map(({ id }) => id) ?? [], board.data?.id);
        return { board, project, columns, tasks };
      },
      { wrapper },
    ).result;

  it('loads the project, columns and cards of a board with one request', async () => {
    mockedApiRequest.mockResolvedValueOnce(answer);

    const result = openBoard();

    await waitFor(() => expect(result.current.tasks.data).toEqual(answer.tasks));
    expect(result.current.project.data).toEqual(answer.project);
    expect(result.current.columns.data).toEqual(answer.columns);
    expect(mockedApiRequest.mock.calls).toEqual([['/api/projects/project-1/board']]);
  });

  it('keeps cards that are on screen already, as they can be newer', async () => {
    const newer = [{ id: 'task-1', columnId: 'todo', title: 'Just renamed' }];
    queryClient.setQueryData(taskKeys.byBoard('board-1'), newer);
    mockedApiRequest.mockResolvedValueOnce(answer);

    const result = openBoard();

    await waitFor(() => expect(result.current.columns.data).toEqual(answer.columns));
    expect(result.current.tasks.data).toEqual(newer);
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
