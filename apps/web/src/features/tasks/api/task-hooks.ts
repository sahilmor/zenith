'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { toastManager } from '@/lib/feedback/toast-manager';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  Subtask,
  Task,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../types';

export const taskKeys = {
  byBoard: (boardId: string | null | undefined) => ['boards', boardId, 'tasks'] as const,
  detail: (taskId: string | null | undefined) => ['tasks', taskId] as const,
  subtasks: (taskId: string | null | undefined) => ['tasks', taskId, 'subtasks'] as const,
};

const noTasks: Task[] = [];
const byOrder = (first: Task, second: Task) => first.order - second.order;

const applyMove = (tasks: Task[], move: ReorderTasksInput): Task[] => {
  const places = new Map(
    move.columns.flatMap(({ columnId, taskIds }) =>
      taskIds.map((id, order) => [id, { columnId, order }] as const),
    ),
  );
  return tasks.map((task) => ({ ...task, ...places.get(task.id) }));
};

const unsavedMoves = new Set<ReorderTasksInput>();

/** What the server says, plus the moves it has not saved yet, so a card never jumps back. */
const withUnsavedMoves = (tasks: Task[]) => [...unsavedMoves].reduce(applyMove, tasks);

/** Changes the cards on screen. A load already on its way may be older, so it starts again. */
const changeBoard = (
  queryClient: QueryClient,
  boardId: string,
  change: (tasks: Task[]) => Task[],
) => {
  const queryKey = taskKeys.byBoard(boardId);
  const loading = queryClient.isFetching({ queryKey }) > 0;
  queryClient.setQueriesData<Task[]>(
    { queryKey },
    (tasks) => tasks && withUnsavedMoves(change(tasks)),
  );
  if (loading) void queryClient.invalidateQueries({ queryKey });
};

const putOnBoard = (queryClient: QueryClient, task: Task) => {
  queryClient.setQueryData(taskKeys.detail(task.id), task);
  changeBoard(queryClient, task.boardId, (tasks) => [
    ...tasks.filter((item) => item.id !== task.id),
    task,
  ]);
};

/**
 * All cards of a board as one list. Kept per column, a card could be in two of them, or in none,
 * while one column was newer than the other.
 */
export function useBoardTasks(columnIds: string[], boardId: string | null | undefined) {
  const query = useQuery({
    queryKey: [...taskKeys.byBoard(boardId), columnIds],
    queryFn: async () => {
      // ponytail: one request per column; add a board endpoint if boards load slowly.
      const columns = await Promise.all(
        columnIds.map((columnId) => apiRequest<Task[]>(`/api/columns/${columnId}/tasks`)),
      );
      // A card moved between two of those answers is in both. The newest one counts.
      const newest = new Map(
        columns
          .flat()
          .sort((first, second) => first.updatedAt.localeCompare(second.updatedAt))
          .map((task) => [task.id, task]),
      );
      return withUnsavedMoves([...newest.values()]);
    },
    enabled: Boolean(boardId) && columnIds.length > 0,
    // A column added later loads in place instead of blanking the whole board.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === boardId ? previous : undefined,
  });
  return { data: query.data ?? noTasks, isLoading: query.isLoading, isError: query.isError };
}

export function useTask(taskId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: taskKeys.detail(taskId),
    queryFn: () => apiRequest<Task>(`/api/tasks/${taskId}`),
    enabled: enabled && Boolean(taskId),
  });
}

export function useCreateTask(columnId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['task-create'],
    meta: {
      loadingTitle: 'Creating task',
      successTitle: 'Task created',
      errorTitle: 'Task creation failed',
    },
    mutationFn: (input: CreateTaskInput) =>
      apiRequest<Task>(`/api/columns/${columnId}/tasks`, { method: 'POST', body: input }),
    onSuccess: (task) => putOnBoard(queryClient, task),
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['task-update'],
    meta: {
      loadingTitle: 'Updating task',
      successTitle: 'Task updated',
      errorTitle: 'Task update failed',
    },
    mutationFn: ({ taskId, input }: { taskId: string; input: UpdateTaskInput }) =>
      apiRequest<Task>(`/api/tasks/${taskId}`, { method: 'PATCH', body: input }),
    onSuccess: (task) => putOnBoard(queryClient, task),
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  const restore = useRestoreTask();
  return useMutation({
    mutationKey: ['task-delete'],
    meta: {
      loadingTitle: 'Archiving task',
      successTitle: 'Task archived',
      errorTitle: 'Task archive failed',
      undo: (task: unknown) => restore.mutate(task as Task),
    },
    mutationFn: (task: Task) => apiRequest<unknown>(`/api/tasks/${task.id}`, { method: 'DELETE' }),
    onSuccess: (_data, task) => {
      changeBoard(queryClient, task.boardId, (tasks) =>
        tasks.filter((item) => item.id !== task.id),
      );
      queryClient.removeQueries({ queryKey: taskKeys.detail(task.id) });
    },
  });
}

export function useRestoreTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['task-restore'],
    meta: {
      loadingTitle: 'Restoring task',
      successTitle: 'Task restored',
      errorTitle: 'Task restore failed',
    },
    mutationFn: (task: Task) =>
      apiRequest<Task>(`/api/tasks/${task.id}/restore`, { method: 'POST' }),
    onSuccess: (task) => putOnBoard(queryClient, task),
  });
}

// Putting a move back is not itself offered for undo.
const undoMoves = new WeakSet<ReorderTasksInput>();

export function useReorderTasks() {
  const queryClient = useQueryClient();
  const shownTasks = (boardId: string) =>
    queryClient.getQueriesData<Task[]>({
      queryKey: taskKeys.byBoard(boardId),
      type: 'active',
    })[0]?.[1] ?? noTasks;
  const idsIn = (tasks: Task[], columnId: string) =>
    tasks
      .filter((task) => task.columnId === columnId && !task.archived)
      .sort(byOrder)
      .map((task) => task.id);

  const reorder = useMutation({
    mutationKey: ['task-reorder'],
    // One at a time, in the order they were made: each move starts from the one before.
    scope: { id: 'task-reorder' },
    meta: { feedback: false },
    mutationFn: (input: ReorderTasksInput) =>
      apiRequest<Task[]>('/api/tasks/reorder', { method: 'POST', body: input }),
    onMutate: async (input) => {
      const queryKey = taskKeys.byBoard(input.boardId);
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueriesData<Task[]>({ queryKey });
      const shown = shownTasks(input.boardId);
      const before = input.columns.map(({ columnId }) => ({
        columnId,
        taskIds: idsIn(shown, columnId),
      }));
      unsavedMoves.add(input);
      changeBoard(queryClient, input.boardId, (tasks) => tasks);
      input.columns.forEach(({ taskIds }) =>
        taskIds.forEach((id) =>
          queryClient.setQueryData<Task>(
            taskKeys.detail(id),
            (task) => task && applyMove([task], input)[0],
          ),
        ),
      );
      return { previous, before };
    },
    onError: (_error, input, context) => {
      unsavedMoves.delete(input);
      context?.previous.forEach(([queryKey, tasks]) => {
        if (tasks) queryClient.setQueryData(queryKey, withUnsavedMoves(tasks));
      });
      void queryClient.invalidateQueries({ queryKey: taskKeys.byBoard(input.boardId) });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
    onSuccess: (_tasks, input, context) => {
      unsavedMoves.delete(input);
      const { boardId } = input;
      const { before } = context;
      const moved = before.flatMap(({ columnId, taskIds }) => {
        const now = input.columns.find((column) => column.columnId === columnId)?.taskIds ?? [];
        return taskIds.filter((id) => !now.includes(id));
      });
      if (moved.length > 0 && !undoMoves.has(input)) {
        const id = toastManager.show({
          title: 'Card moved',
          variant: 'success',
          durationMs: 8000,
          undo: {
            label: 'Undo',
            onClick: () => {
              toastManager.dismiss(id);
              // Only this card goes back. Whatever else has moved since then stays.
              const columns = before.map(({ columnId, taskIds }) => {
                const now = idsIn(shownTasks(boardId), columnId).filter(
                  (taskId) => !moved.includes(taskId),
                );
                taskIds.forEach((taskId, index) => {
                  if (moved.includes(taskId)) now.splice(index, 0, taskId);
                });
                return { columnId, taskIds: now };
              });
              const back: ReorderTasksInput = { boardId, columns };
              undoMoves.add(back);
              reorder.mutate(back);
            },
          },
        });
      }
      // The board shows this move already. The answer to it is not used: it can be older than a card
      // that was added or edited meanwhile. So the board loads again, once no move is left to save.
      if (unsavedMoves.size === 0)
        void queryClient.invalidateQueries({ queryKey: taskKeys.byBoard(boardId) });
    },
  });
  return reorder;
}

export function useSubtasks(taskId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: taskKeys.subtasks(taskId),
    queryFn: () => apiRequest<Subtask[]>(`/api/tasks/${taskId}/subtasks`),
    enabled: enabled && Boolean(taskId),
  });
}

export function useCreateSubtask(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['subtask-create'],
    meta: {
      loadingTitle: 'Creating subtask',
      successTitle: 'Subtask created',
      errorTitle: 'Subtask creation failed',
    },
    mutationFn: (input: CreateSubtaskInput) =>
      apiRequest<Subtask>(`/api/tasks/${taskId}/subtasks`, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) }),
  });
}

export function useUpdateSubtask(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['subtask-update'],
    meta: { feedback: false },
    mutationFn: ({ subtaskId, input }: { subtaskId: string; input: UpdateSubtaskInput }) =>
      apiRequest<Subtask>(`/api/subtasks/${subtaskId}`, { method: 'PATCH', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) }),
  });
}

export function useDeleteSubtask(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['subtask-delete'],
    meta: {
      loadingTitle: 'Deleting subtask',
      successTitle: 'Subtask deleted',
      errorTitle: 'Subtask delete failed',
    },
    mutationFn: (subtaskId: string) =>
      apiRequest<unknown>(`/api/subtasks/${subtaskId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) }),
  });
}
