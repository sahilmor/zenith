'use client';

import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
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
  byColumn: (columnId: string | null | undefined) => ['columns', columnId, 'tasks'] as const,
  detail: (taskId: string | null | undefined) => ['tasks', taskId] as const,
  subtasks: (taskId: string | null | undefined) => ['tasks', taskId, 'subtasks'] as const,
};

// Defined outside the hook so the combined list only changes when a query does.
const combineTasks = (queries: UseQueryResult<Task[]>[]) => {
  const data = queries.flatMap((query) => query.data ?? []);
  return {
    data,
    // A column added later loads in place instead of blanking the whole board.
    isLoading: data.length === 0 && queries.some((query) => query.isLoading),
    isError: queries.some((query) => query.isError),
  };
};

export function useBoardTasks(columnIds: string[], boardId: string | null | undefined) {
  return useQueries({
    queries: columnIds.map((columnId) => ({
      queryKey: taskKeys.byColumn(columnId),
      queryFn: () => apiRequest<Task[]>(`/api/columns/${columnId}/tasks`),
      enabled: Boolean(boardId),
    })),
    combine: combineTasks,
  });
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
    onSuccess: (task) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.byColumn(columnId) });
      queryClient.setQueryData(taskKeys.detail(task.id), task);
    },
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
    onSuccess: (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      queryClient.invalidateQueries({ queryKey: taskKeys.byColumn(task.columnId) });
    },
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
      queryClient.invalidateQueries({ queryKey: taskKeys.byColumn(task.columnId) });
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
    onSuccess: (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      queryClient.invalidateQueries({ queryKey: taskKeys.byColumn(task.columnId) });
    },
  });
}

// Putting a move back is not itself offered for undo.
const undoMoves = new WeakSet<ReorderTasksInput>();

export function useReorderTasks() {
  const queryClient = useQueryClient();
  const reorder = useMutation({
    mutationKey: ['task-reorder'],
    meta: { feedback: false },
    mutationFn: (input: ReorderTasksInput) =>
      apiRequest<Task[]>('/api/tasks/reorder', { method: 'POST', body: input }),
    onMutate: async (input) => {
      await Promise.all(
        input.columns.map((column) =>
          queryClient.cancelQueries({ queryKey: taskKeys.byColumn(column.columnId) }),
        ),
      );
      const previous = input.columns.map((column) => ({
        columnId: column.columnId,
        tasks: queryClient.getQueryData<Task[]>(taskKeys.byColumn(column.columnId)) ?? [],
      }));
      const previousTasks = new Map(
        previous.flatMap((item) => item.tasks.map((task) => [task.id, task])),
      );
      input.columns.forEach((column) => {
        const nextTasks = column.taskIds
          .map((taskId, order) => {
            const task = previousTasks.get(taskId);
            return task ? { ...task, columnId: column.columnId, order } : null;
          })
          .filter((task): task is Task => task !== null);
        queryClient.setQueryData(taskKeys.byColumn(column.columnId), nextTasks);
      });
      return { previous };
    },
    onError: (_error, _input, context) => {
      context?.previous.forEach((item) => {
        queryClient.setQueryData(taskKeys.byColumn(item.columnId), item.tasks);
      });
      void queryClient.invalidateQueries({ queryKey: ['columns'] });
    },
    onSuccess: (tasks, input, context) => {
      const before = context?.previous ?? [];
      const moved = before.some(({ columnId, tasks: was }) => {
        const now = input.columns.find((column) => column.columnId === columnId)?.taskIds ?? [];
        return was.some((task) => !now.includes(task.id));
      });
      if (moved && !undoMoves.has(input)) {
        const back: ReorderTasksInput = {
          boardId: input.boardId,
          columns: before.map(({ columnId, tasks: was }) => ({
            columnId,
            taskIds: was.map((task) => task.id),
          })),
        };
        undoMoves.add(back);
        const id = toastManager.show({
          title: 'Card moved',
          variant: 'success',
          durationMs: 8000,
          undo: {
            label: 'Undo',
            onClick: () => {
              toastManager.dismiss(id);
              reorder.mutate(back);
            },
          },
        });
      }
      const grouped = new Map<string, Task[]>();
      tasks.forEach((task) => {
        grouped.set(task.columnId, [...(grouped.get(task.columnId) ?? []), task]);
        queryClient.setQueryData(taskKeys.detail(task.id), task);
      });
      grouped.forEach((columnTasks, columnId) => {
        queryClient.setQueryData(
          taskKeys.byColumn(columnId),
          columnTasks.sort((first, second) => first.order - second.order),
        );
      });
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
