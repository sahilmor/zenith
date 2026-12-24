'use client';

import type { PresenceSnapshotPayload, RealtimeMutationPayload } from '@pm/types';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { boardKeys } from '@/features/boards/api/board-hooks';
import { projectKeys } from '@/features/projects/api/project-hooks';
import { collaborationKeys } from '@/features/tasks/api/task-collaboration-hooks';
import { taskKeys } from '@/features/tasks/api/task-hooks';
import { workspaceKeys } from '@/features/workspaces/api/workspace-hooks';
import { refreshSession, tabId } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { createRealtimeSocket, type RealtimeSocket } from './socket-client';

interface RealtimeContextValue {
  readonly socket: RealtimeSocket | null;
  readonly connected: boolean;
  readonly presence: Record<string, PresenceSnapshotPayload>;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

const presenceKey = (payload: PresenceSnapshotPayload): string =>
  `${payload.scope}:${payload.roomId}`;

export function RealtimeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<RealtimeSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<Record<string, PresenceSnapshotPayload>>({});

  useEffect(() => {
    if (!accessToken) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const nextSocket = createRealtimeSocket(accessToken);
    setSocket(nextSocket);

    let connectedBefore = false;
    nextSocket.on('connect', () => {
      setConnected(true);
      // Events sent while this tab was offline are lost, so catch up on everything.
      if (connectedBefore) void queryClient.invalidateQueries();
      connectedBefore = true;
    });
    // The server turned the token down (it expires), so get a new one; a new socket uses it.
    nextSocket.on('connect_error', () => {
      if (nextSocket.active) return;
      refreshSession(accessToken)
        .then((refreshed) => {
          if (!refreshed) useAuthStore.getState().clearSession();
        })
        .catch(() => undefined);
    });
    nextSocket.on('disconnect', () => setConnected(false));
    nextSocket.on('presence:snapshot', (payload: PresenceSnapshotPayload) =>
      setPresence((current) => ({ ...current, [presenceKey(payload)]: payload })),
    );
    nextSocket.on('notification:event', () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    nextSocket.on('realtime:event', (payload: RealtimeMutationPayload) => {
      const { resource, workspaceId: eventWorkspaceId, projectId, boardId, taskId } = payload;
      // Also for this tab's own changes: Undo can move a card back while a team's page is open.
      if (resource === 'task' || resource === 'column' || resource === 'project')
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.teamCards() });
      // This tab shows its own changes already. The same person's other tabs and devices do not.
      if (payload.actorId === userId && payload.tabId === tabId) return;
      // Teams changed, or (with no project named) what this person may see has. So forget what isn't
      // on the screen, which may be of a project they lost, and look at the rest again.
      if (resource === 'team' || (resource === 'project' && !projectId)) {
        queryClient.removeQueries({ type: 'inactive' });
        void queryClient.invalidateQueries();
        return;
      }
      if (resource === 'workspace' || resource === 'member') {
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.all, exact: true });
        void queryClient.invalidateQueries({
          queryKey: workspaceKeys.detail(eventWorkspaceId),
          exact: true,
        });
      }
      if (resource === 'member')
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.members(eventWorkspaceId) });
      if (resource === 'project') {
        void queryClient.invalidateQueries({ queryKey: projectKeys.byWorkspace(eventWorkspaceId) });
        if (projectId)
          void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
      }
      if (resource === 'column' && boardId)
        void queryClient.invalidateQueries({ queryKey: boardKeys.columns(boardId) });
      // ponytail: reloads the whole board; patch the cache from the event if boards get big.
      if (resource === 'task' && boardId)
        void queryClient.invalidateQueries({ queryKey: taskKeys.byBoard(boardId) });
      if (taskId) {
        void queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
        void queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) });
        void queryClient.invalidateQueries({ queryKey: collaborationKeys.comments(taskId) });
        void queryClient.invalidateQueries({ queryKey: collaborationKeys.activity(taskId) });
      }
    });

    nextSocket.connect();

    return () => {
      nextSocket.removeAllListeners();
      nextSocket.disconnect();
      setSocket((current) => (current === nextSocket ? null : current));
      setConnected(false);
    };
  }, [accessToken, queryClient, userId]);

  useEffect(() => {
    if (!socket || !connected || !workspaceId) return undefined;
    socket.emit('room:join', { scope: 'workspace', id: workspaceId });
    return () => {
      socket.emit('room:leave', { scope: 'workspace', id: workspaceId });
    };
  }, [connected, socket, workspaceId]);

  const value = useMemo(() => ({ socket, connected, presence }), [connected, presence, socket]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export const useRealtimeContext = (): RealtimeContextValue => {
  const context = useContext(RealtimeContext);
  if (!context) throw new Error('useRealtimeContext must be used inside RealtimeProvider');
  return context;
};
