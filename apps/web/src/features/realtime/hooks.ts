'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { PresenceSnapshotPayload } from '@pm/types';
import { taskKeys } from '@/features/tasks/api/task-hooks';
import { useRealtimeContext } from './realtime-provider';

type RoomScope = 'workspace' | 'project' | 'board' | 'task';

export function useRealtimeRoom(scope: RoomScope, id: string | null | undefined) {
  const { socket, connected } = useRealtimeContext();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket || !connected || !id) return undefined;
    socket.emit('room:join', { scope, id }, () => {
      // The cards were loaded before this tab could hear of changes. Catch up on what it missed.
      if (scope === 'board') void queryClient.invalidateQueries({ queryKey: taskKeys.byBoard(id) });
    });
    return () => {
      socket.emit('room:leave', { scope, id });
    };
  }, [connected, id, queryClient, scope, socket]);
}

export function usePresence(
  scope: RoomScope,
  id: string | null | undefined,
): PresenceSnapshotPayload | null {
  const { presence } = useRealtimeContext();
  return id ? (presence[`${scope}:${id}`] ?? null) : null;
}
