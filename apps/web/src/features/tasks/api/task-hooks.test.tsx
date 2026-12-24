import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/api/client';
import { toastManager } from '@/lib/feedback/toast-manager';
import { taskKeys, useBoardTasks, useCreateTask, useReorderTasks } from './task-hooks';
import type { ReorderTasksInput, Task } from '../types';

vi.mock('@/lib/api/client', () => ({
  apiRequest: vi.fn(),
}));

const mockedApiRequest = vi.mocked(apiRequest);

const makeTask = (id: string, columnId: string, order: number): Task => ({
  id,
  workspaceId: 'workspace',
  projectId: 'project',
  boardId: 'board',
  columnId,
  title: id,
  description: null,
  order,
  number: null,
  priority: 'medium',
  status: 'open',
  assigneeIds: [],
  reporterId: 'user',
  labels: [],
  dueDate: null,
  archived: false,
  createdBy: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
};

describe('task hooks', () => {
  beforeEach(() => {
    mockedApiRequest.mockReset();
  });

  it('creates tasks through the column endpoint', async () => {
    mockedApiRequest.mockResolvedValueOnce(makeTask('task-1', 'todo', 0));
    const { wrapper } = createWrapper();

    const { result } = renderHook(() => useCreateTask('todo'), { wrapper });
    result.current.mutate({ title: 'Ship board', priority: 'high' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiRequest).toHaveBeenCalledWith('/api/columns/todo/tasks', {
      method: 'POST',
      body: { title: 'Ship board', priority: 'high' },
    });
  });

  /** A board open on screen, with a server that keeps cards and answers moves when told to. */
  const openBoard = async (cards: Task[]) => {
    let saved = cards;
    const answers: ((fail?: boolean) => void)[] = [];
    mockedApiRequest.mockImplementation((path, options) => {
      const columnId = /columns\/(\w+)\/tasks/.exec(path)?.[1];
      if (columnId && options?.method === 'POST') {
        const { title } = options.body as { title: string };
        const card = makeTask(title, columnId, 0);
        saved = [...saved, card];
        return Promise.resolve(card);
      }
      if (path === '/api/boards/board/tasks') return Promise.resolve(saved);
      const { columns } = options?.body as ReorderTasksInput;
      const place = (tasks: Task[]) =>
        tasks.map((task) => {
          const column = columns.find(({ taskIds }) => taskIds.includes(task.id));
          return column
            ? { ...task, columnId: column.columnId, order: column.taskIds.indexOf(task.id) }
            : task;
        });
      // The answer lists the cards there were when the move came in, not any added since.
      const then = saved;
      return new Promise((resolve, reject) =>
        answers.push((fail) => {
          if (fail) return reject(new Error('Network down'));
          saved = place(saved);
          return resolve(place(then));
        }),
      );
    });
    const { queryClient, wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        board: useBoardTasks(['todo', 'review', 'done'], 'board'),
        reorder: useReorderTasks(),
        create: useCreateTask('done'),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.board.data).toHaveLength(cards.length));
    return {
      queryClient,
      answers,
      move: (columns: Record<string, string[]>) =>
        act(() =>
          result.current.reorder.mutate({
            boardId: 'board',
            columns: Object.entries(columns).map(([columnId, taskIds]) => ({ columnId, taskIds })),
          }),
        ),
      add: (title: string) => act(() => result.current.create.mutateAsync({ title })),
      /** Every card as "id@column", so a card that is there twice shows up twice. */
      cards: () => result.current.board.data.map((task) => `${task.id}@${task.columnId}`).sort(),
    };
  };
  const two = [makeTask('one', 'todo', 0), makeTask('two', 'todo', 1)];

  it('puts a card back when its move cannot be saved', async () => {
    const board = await openBoard(two);
    board.move({ todo: ['two'], done: ['one'] });
    await waitFor(() => expect(board.cards()).toEqual(['one@done', 'two@todo']));
    await waitFor(() => expect(board.answers).toHaveLength(1));
    board.answers[0]?.(true);
    await waitFor(() => expect(board.cards()).toEqual(['one@todo', 'two@todo']));
  });

  it('keeps each card in one column when a second one moves before the first is saved', async () => {
    const board = await openBoard(two);
    board.move({ todo: ['two'], review: ['one'] });
    await waitFor(() => expect(board.cards()).toEqual(['one@review', 'two@todo']));
    board.move({ todo: [], done: ['two'] });
    const both = ['one@review', 'two@done'];
    await waitFor(() => expect(board.cards()).toEqual(both));

    // Saved one after the other. The first answer does not know about the second move yet.
    expect(board.answers).toHaveLength(1);
    board.answers[0]?.();
    await waitFor(() => expect(board.answers).toHaveLength(2));
    expect(board.cards()).toEqual(both);
    board.answers[1]?.();
    await waitFor(() => expect(board.queryClient.isMutating()).toBe(0));
    expect(board.cards()).toEqual(both);
  });

  it('keeps a move that is still being saved when a teammate changes the board', async () => {
    const board = await openBoard(two);
    board.move({ todo: ['two'], review: ['one'] });
    await waitFor(() => expect(board.cards()).toEqual(['one@review', 'two@todo']));
    await act(() => board.queryClient.invalidateQueries({ queryKey: taskKeys.byBoard('board') }));
    expect(board.cards()).toEqual(['one@review', 'two@todo']);
    board.answers[0]?.();
    await waitFor(() => expect(board.queryClient.isMutating()).toBe(0));
    expect(board.cards()).toEqual(['one@review', 'two@todo']);
  });

  it('keeps a card that was added while a move was being saved', async () => {
    const board = await openBoard(two);
    board.move({ todo: ['two'], review: ['one'] });
    await waitFor(() => expect(board.answers).toHaveLength(1));
    await board.add('new');
    const all = ['new@done', 'one@review', 'two@todo'];
    await waitFor(() => expect(board.cards()).toEqual(all));
    board.answers[0]?.();
    await waitFor(() => expect(board.queryClient.isMutating()).toBe(0));
    await waitFor(() => expect(board.queryClient.isFetching()).toBe(0));
    expect(board.cards()).toEqual(all);
  });

  it('leaves out cards of a column that is no longer on the board', async () => {
    const board = await openBoard(two);
    act(() =>
      board.queryClient.setQueryData(taskKeys.byBoard('board'), [
        ...two,
        makeTask('hidden', 'archived', 0),
      ]),
    );
    expect(board.cards()).toEqual(['one@todo', 'two@todo']);
  });

  it('offers Undo once, and Undo puts back that card and no other', async () => {
    const shown = vi.spyOn(toastManager, 'show');
    const board = await openBoard(two);
    board.move({ todo: ['two'], review: ['one'] });
    await waitFor(() => expect(board.answers).toHaveLength(1));
    board.answers[0]?.();
    await waitFor(() => expect(shown).toHaveBeenCalledTimes(1));
    expect(shown.mock.calls[0]?.[0].title).toBe('Card moved');
    board.move({ todo: [], done: ['two'] });
    await waitFor(() => expect(board.answers).toHaveLength(2));
    board.answers[1]?.();
    await waitFor(() => expect(shown).toHaveBeenCalledTimes(2));

    act(() => shown.mock.calls[0]?.[0].undo?.onClick());
    await waitFor(() => expect(board.answers).toHaveLength(3));
    board.answers[2]?.();
    await waitFor(() => expect(board.queryClient.isMutating()).toBe(0));
    expect(board.cards()).toEqual(['one@todo', 'two@done']);
    // Putting it back does not offer another Undo.
    expect(shown).toHaveBeenCalledTimes(2);
    shown.mockRestore();
  });
});
