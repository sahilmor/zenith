'use client';

import type { ProjectBoard } from '@pm/types';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { projectKeys } from '@/features/projects/api/project-hooks';
import { taskKeys } from '@/features/tasks/api/task-hooks';
import { apiRequest } from '@/lib/api/client';
import type { Board, BoardColumn, CreateColumnInput, UpdateColumnInput } from '../types';

export const boardKeys = {
  byProject: (projectId: string | null | undefined) => ['projects', projectId, 'board'] as const,
  columns: (boardId: string | null | undefined) => ['boards', boardId, 'columns'] as const,
};

/**
 * Loads a board with its project, columns and cards in one request, and hands each to the hook that
 * looks after it. What is there already stays: it can be newer, and its own hook reloads it.
 */
export function useProjectBoard(projectId: string) {
  const queryClient = useQueryClient();
  const fill = (queryKey: QueryKey, data: unknown) => {
    if (!queryClient.getQueryData(queryKey)) queryClient.setQueryData(queryKey, data);
  };
  return useQuery({
    queryKey: boardKeys.byProject(projectId),
    queryFn: async (): Promise<Board> => {
      const { project, columns, tasks, ...board } = await apiRequest<ProjectBoard>(
        `/api/projects/${projectId}/board`,
      );
      fill(projectKeys.detail(projectId), project);
      fill(boardKeys.columns(board.id), columns);
      fill(taskKeys.byBoard(board.id), tasks);
      return board;
    },
  });
}

export function useColumns(boardId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: boardKeys.columns(boardId),
    queryFn: () => apiRequest<BoardColumn[]>(`/api/boards/${boardId}/columns`),
    enabled: enabled && Boolean(boardId),
  });
}

export function useCreateColumn(boardId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['column-create'],
    meta: {
      loadingTitle: 'Creating column',
      successTitle: 'Column created',
      errorTitle: 'Column creation failed',
    },
    mutationFn: (input: CreateColumnInput) =>
      apiRequest<BoardColumn>(`/api/boards/${boardId}/columns`, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: boardKeys.columns(boardId) }),
  });
}

export function useUpdateColumn(boardId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['column-update'],
    meta: {
      loadingTitle: 'Updating column',
      successTitle: 'Column updated',
      errorTitle: 'Column update failed',
    },
    mutationFn: ({ columnId, input }: { columnId: string; input: UpdateColumnInput }) =>
      apiRequest<BoardColumn>(`/api/columns/${columnId}`, { method: 'PATCH', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: boardKeys.columns(boardId) }),
  });
}

export function useDeleteColumn(boardId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['column-delete'],
    meta: {
      loadingTitle: 'Archiving column',
      successTitle: 'Column archived',
      errorTitle: 'Column archive failed',
    },
    mutationFn: (columnId: string) =>
      apiRequest<unknown>(`/api/columns/${columnId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: boardKeys.columns(boardId) }),
  });
}
