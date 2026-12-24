import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { projectKeys } from '@/features/projects/api/project-hooks';
import { workspaceKeys } from '@/features/workspaces/api/workspace-hooks';
import { taskKeys } from '@/features/tasks/api/task-hooks';
import { tabId } from '@/lib/api/client';
import { useRealtimeRoom } from './hooks';
import { RealtimeProvider } from './realtime-provider';

type Handler = (payload?: unknown) => void;

class FakeSocket {
  public readonly handlers = new Map<string, Handler[]>();
  public readonly emitted: { event: string; payload: unknown }[] = [];
  public readonly acks: (() => void)[] = [];

  public connect() {
    this.emitServer('connect');
  }

  public disconnect() {
    this.emitServer('disconnect');
  }

  public on(event: string, handler: Handler) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  public emit(event: string, payload: unknown, ack?: () => void) {
    this.emitted.push({ event, payload });
    if (ack) this.acks.push(ack);
  }

  public removeAllListeners() {
    this.handlers.clear();
  }

  public emitServer(event: string, payload?: unknown) {
    (this.handlers.get(event) ?? []).forEach((handler) => handler(payload));
  }
}

const authState = vi.hoisted(() => ({
  accessToken: 'access-token',
  user: { id: 'user-1' },
}));

const workspaceState = vi.hoisted(() => ({
  currentWorkspaceId: 'workspace-1',
}));

const socketState = vi.hoisted(() => ({
  socket: null as FakeSocket | null,
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (selector: (state: typeof authState) => unknown) => selector(authState),
}));

vi.mock('@/stores/workspace-store', () => ({
  useWorkspaceStore: (selector: (state: typeof workspaceState) => unknown) =>
    selector(workspaceState),
}));

vi.mock('./socket-client', () => ({
  createRealtimeSocket: () => {
    socketState.socket = new FakeSocket();
    return socketState.socket;
  },
}));

function wrapper(queryClient: QueryClient, children: ReactNode) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('RealtimeProvider', () => {
  beforeEach(() => {
    socketState.socket = null;
    authState.accessToken = 'access-token';
    authState.user = { id: 'user-1' };
    workspaceState.currentWorkspaceId = 'workspace-1';
  });

  it('joins the current workspace room after connecting', async () => {
    const queryClient = new QueryClient();
    render(wrapper(queryClient, <RealtimeProvider>Ready</RealtimeProvider>));

    await waitFor(() =>
      expect(socketState.socket?.emitted).toContainEqual({
        event: 'room:join',
        payload: { scope: 'workspace', id: 'workspace-1' },
      }),
    );
  });

  it('invalidates affected queries for incoming realtime events from other users', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(projectKeys.byWorkspace('workspace-1'), []);
    queryClient.setQueryData(workspaceKeys.detail('workspace-1'), { id: 'workspace-1' });
    render(wrapper(queryClient, <RealtimeProvider>Ready</RealtimeProvider>));

    await waitFor(() => expect(socketState.socket).not.toBeNull());
    socketState.socket?.emitServer('realtime:event', {
      id: 'event-1',
      resource: 'project',
      action: 'created',
      workspaceId: 'workspace-1',
      projectId: 'project-1',
      actorId: 'user-2',
      timestamp: new Date().toISOString(),
    });

    await waitFor(() =>
      expect(queryClient.getQueryState(projectKeys.byWorkspace('workspace-1'))?.isInvalidated).toBe(
        true,
      ),
    );
    // A project event leaves unrelated data alone.
    expect(queryClient.getQueryState(workspaceKeys.detail('workspace-1'))?.isInvalidated).toBe(
      false,
    );
  });

  it.each([
    ['skips a change made in this tab', { actorId: 'user-1', tabId }, false],
    ['shows a change of the same person in another tab', { actorId: 'user-1', tabId: 'b' }, true],
    ['shows a change that names no tab', { actorId: 'user-1' }, true],
    ["shows someone else's change, whatever tab it names", { actorId: 'user-2', tabId }, true],
  ])('%s', async (_name, from, reloads) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(taskKeys.byBoard('board-1'), []);
    queryClient.setQueryData(workspaceKeys.teamCards('team-1'), []);
    render(wrapper(queryClient, <RealtimeProvider>Ready</RealtimeProvider>));
    await waitFor(() => expect(socketState.socket).not.toBeNull());
    socketState.socket?.emitServer('realtime:event', {
      id: 'event-1',
      resource: 'task',
      action: 'created',
      workspaceId: 'workspace-1',
      projectId: 'project-1',
      boardId: 'board-1',
      taskId: 'task-1',
      timestamp: new Date().toISOString(),
      ...from,
    });
    const stale = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated;
    expect(stale(taskKeys.byBoard('board-1'))).toBe(reloads);
    // A team's page is not changed by hand anywhere, so it always looks again.
    expect(stale(workspaceKeys.teamCards('team-1'))).toBe(true);
  });

  it('forgets the boards it kept when what this person may see has changed', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(taskKeys.byBoard('board-1'), [{ id: 'task-1' }]);
    render(wrapper(queryClient, <RealtimeProvider>Ready</RealtimeProvider>));
    await waitFor(() => expect(socketState.socket).not.toBeNull());
    socketState.socket?.emitServer('realtime:event', {
      id: 'event-1',
      resource: 'project',
      action: 'updated',
      workspaceId: 'workspace-1',
      actorId: 'user-2',
      timestamp: new Date().toISOString(),
    });
    expect(queryClient.getQueryData(taskKeys.byBoard('board-1'))).toBeUndefined();
  });

  it('reloads the cards of a board once it hears of changes, as it may have missed some', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(taskKeys.byBoard('board-1'), []);
    function Board() {
      useRealtimeRoom('board', 'board-1');
      return null;
    }
    render(
      wrapper(
        queryClient,
        <RealtimeProvider>
          <Board />
        </RealtimeProvider>,
      ),
    );
    await waitFor(() => expect(socketState.socket?.acks).toHaveLength(1));
    const stale = () => queryClient.getQueryState(taskKeys.byBoard('board-1'))?.isInvalidated;
    expect(stale()).toBe(false);
    socketState.socket?.acks[0]?.();
    expect(stale()).toBe(true);
  });

  it('refetches everything after reconnecting, as events were missed meanwhile', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(workspaceKeys.detail('workspace-1'), { id: 'workspace-1' });
    render(wrapper(queryClient, <RealtimeProvider>Ready</RealtimeProvider>));
    await waitFor(() => expect(socketState.socket).not.toBeNull());
    expect(queryClient.getQueryState(workspaceKeys.detail('workspace-1'))?.isInvalidated).toBe(
      false,
    );

    socketState.socket?.emitServer('disconnect');
    socketState.socket?.emitServer('connect');

    expect(queryClient.getQueryState(workspaceKeys.detail('workspace-1'))?.isInvalidated).toBe(
      true,
    );
  });
});
