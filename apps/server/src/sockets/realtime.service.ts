import type { NotificationSummary, RealtimeMutationPayload } from '@pm/types';
import { randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import { boardRoom, projectRoom, taskRoom, userRoom, workspaceRoom } from './rooms.js';
import { connectionManager } from './connection-manager.js';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from './socket.types.js';

export type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

class RealtimeService {
  private io: RealtimeServer | null = null;

  public bind(io: RealtimeServer): void {
    this.io = io;
  }

  public emitMutation<TData>(
    input: Omit<RealtimeMutationPayload<TData>, 'id' | 'timestamp'>,
  ): void {
    if (!this.io) return;
    const payload: RealtimeMutationPayload<TData> = {
      ...input,
      id: randomUUID(),
      timestamp: new Date().toISOString(),
    };

    const rooms = new Set<string>([workspaceRoom(payload.workspaceId)]);
    if (payload.projectId) rooms.add(projectRoom(payload.projectId));
    if (payload.boardId) rooms.add(boardRoom(payload.boardId));
    if (payload.taskId) rooms.add(taskRoom(payload.taskId));

    // One call for all rooms, so a client that joined several of them hears each event once.
    this.io.to([...rooms]).emit('realtime:event', payload);
  }

  /** Takes someone out of a workspace's rooms once they leave it or are removed from it. */
  public async removeFromWorkspace(userId: string, workspaceId: string): Promise<void> {
    if (!this.io) return;
    for (const socket of await this.io.in(userRoom(userId)).fetchSockets()) {
      for (const [room, roomWorkspaceId] of socket.data.roomWorkspaceIds) {
        if (roomWorkspaceId !== workspaceId) continue;
        socket.leave(room);
        socket.data.joinedRooms.delete(room);
        socket.data.roomWorkspaceIds.delete(room);
        connectionManager.leave(socket, room);
        const snapshot = connectionManager.snapshot(room);
        if (snapshot) this.io.to(room).emit('presence:snapshot', snapshot);
      }
    }
  }

  public emitNotification(notification: NotificationSummary): void {
    this.io?.to(userRoom(notification.userId)).emit('notification:event', notification);
  }
}

export const realtimeService = new RealtimeService();
