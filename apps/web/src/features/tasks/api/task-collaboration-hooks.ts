'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import type { CreateCommentInput, TaskActivity, TaskComment, UpdateCommentInput } from '../types';

export const collaborationKeys = {
  comments: (taskId: string | null | undefined) => ['tasks', taskId, 'comments'] as const,
  activity: (taskId: string | null | undefined) => ['tasks', taskId, 'activity'] as const,
};

export function useComments(taskId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: collaborationKeys.comments(taskId),
    queryFn: () => apiRequest<TaskComment[]>(`/api/tasks/${taskId}/comments`),
    enabled: enabled && Boolean(taskId),
  });
}

export function useCreateComment(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['comment-create'],
    meta: {
      loadingTitle: 'Posting comment',
      successTitle: 'Comment posted',
      errorTitle: 'Comment failed',
    },
    mutationFn: (input: CreateCommentInput) =>
      apiRequest<TaskComment>(`/api/tasks/${taskId}/comments`, { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collaborationKeys.comments(taskId) });
      queryClient.invalidateQueries({ queryKey: collaborationKeys.activity(taskId) });
    },
  });
}

export function useUpdateComment(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['comment-update'],
    meta: {
      loadingTitle: 'Updating comment',
      successTitle: 'Comment updated',
      errorTitle: 'Comment update failed',
    },
    mutationFn: ({ commentId, input }: { commentId: string; input: UpdateCommentInput }) =>
      apiRequest<TaskComment>(`/api/comments/${commentId}`, { method: 'PATCH', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collaborationKeys.comments(taskId) });
      queryClient.invalidateQueries({ queryKey: collaborationKeys.activity(taskId) });
    },
  });
}

export function useDeleteComment(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['comment-delete'],
    meta: {
      loadingTitle: 'Deleting comment',
      successTitle: 'Comment deleted',
      errorTitle: 'Comment delete failed',
    },
    mutationFn: (commentId: string) =>
      apiRequest<unknown>(`/api/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collaborationKeys.comments(taskId) });
      queryClient.invalidateQueries({ queryKey: collaborationKeys.activity(taskId) });
    },
  });
}

export function useCreateReply(taskId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['comment-reply-create'],
    meta: {
      loadingTitle: 'Posting reply',
      successTitle: 'Reply posted',
      errorTitle: 'Reply failed',
    },
    mutationFn: ({ commentId, input }: { commentId: string; input: CreateCommentInput }) =>
      apiRequest<TaskComment>(`/api/comments/${commentId}/replies`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collaborationKeys.comments(taskId) });
      queryClient.invalidateQueries({ queryKey: collaborationKeys.activity(taskId) });
    },
  });
}

export function useActivity(taskId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: collaborationKeys.activity(taskId),
    queryFn: () => apiRequest<TaskActivity[]>(`/api/tasks/${taskId}/activity`),
    enabled: enabled && Boolean(taskId),
  });
}
