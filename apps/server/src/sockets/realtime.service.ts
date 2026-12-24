import type { NotificationSummary, RealtimeMutationPayload } from '@pm/types';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import type { RemoteSocket, Server } from 'socket.io';
import { requestTab } from '../middleware/request-context.middleware.js';
import { ProjectRepository } from '../features/projects/repositories/project.repository.js';
import { WorkspaceRepository } from '../features/workspaces/repositories/workspace.repository.js';
import { canSeeProject } from '../utils/workspace-access.js';
import {
  audienceRoom,
  boardRoom,
  projectRoom,
  taskRoom,
  userRoom,
  workspaceRoom,
} from './rooms.js';
import { connectionManager } from './connection-manager.js';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from './socket.types.js';

export type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

type AnySocket = Pick<
  RemoteSocket<ServerToClientEvents, SocketData>,
  'id' | 'data' | 'join' | 'leave' | 'emit'
>;

/** What every event carries. The tab the change was made in shows it already, and skips the event. */
const stamp = () => {
  const tabId = requestTab.getStore();
  return { id: randomUUID(), timestamp: new Date().toISOString(), ...(tabId ? { tabId } : {}) };
};

class RealtimeService {
  private io: RealtimeServer | null = null;
  private readonly projects = new ProjectRepository();
  private readonly workspaces = new WorkspaceRepository();
  // Who has a card open is also told to its board, so the board can show it on the card.
  // ponytail: in-memory, like connectionManager; move both to Redis if the server ever scales out.
  private readonly boardOfTaskRoom = new Map<string, string>();

  public bind(io: RealtimeServer): void {
    this.io = io;
  }

  public emitMutation<TData>(
    input: Omit<RealtimeMutationPayload<TData>, 'id' | 'timestamp' | 'tabId'>,
  ): void {
    if (!this.io) return;
    const payload: RealtimeMutationPayload<TData> = {
      ...input,
      ...stamp(),
    };

    // What happens in a project is only for the people who may see it, not for the whole workspace.
    // Whoever made or joined a workspace may have other tabs, which are not in its room yet.
    const rooms = new Set<string>(
      payload.projectId
        ? [audienceRoom(payload.projectId), projectRoom(payload.projectId)]
        : [workspaceRoom(payload.workspaceId), userRoom(payload.actorId)],
    );
    if (payload.boardId) rooms.add(boardRoom(payload.boardId));
    if (payload.taskId) rooms.add(taskRoom(payload.taskId));

    // One call for all rooms, so a client that joined several of them hears each event once.
    this.io.to([...rooms]).emit('realtime:event', payload);
  }

  /**
   * Puts everyone's live updates in step with what they may see in a workspace right now. Call it
   * after anything that changes that. Whoever gained or lost a project is told to look again, but
   * not which project. The rooms are read after the database, so someone who opened a board just
   * before losing it is taken out as well.
   */
  public async syncAccess(workspaceId: string, actorId: string, onlySocketId = ''): Promise<void> {
    if (!this.io) return;
    const id = new Types.ObjectId(workspaceId);
    const [projects, members] = await Promise.all([
      this.projects.listByWorkspace(id),
      this.workspaces.findActiveMembers(id),
    ]);
    // ponytail: looks at every open tab; index them by workspace if thousands are ever online.
    for (const socket of await this.io.fetchSockets()) {
      if (onlySocketId && socket.id !== onlySocketId) continue;
      const member = members.find(({ userId }) => userId.equals(socket.data.user._id));
      const visible = new Set<string>(
        member ? projects.filter((item) => canSeeProject(member, item)).map((item) => item.id) : [],
      );
      const lost = [...socket.data.rooms].filter(
        ([, place]) =>
          place.workspaceId === workspaceId &&
          (!member || (place.projectId !== null && !visible.has(place.projectId))),
      );
      lost.forEach(([room]) => this.leave(socket, room));
      const gained = socket.data.rooms.has(workspaceRoom(workspaceId))
        ? [...visible].filter((projectId) => !socket.data.rooms.has(audienceRoom(projectId)))
        : [];
      gained.forEach((projectId) => {
        socket.join(audienceRoom(projectId));
        socket.data.rooms.set(audienceRoom(projectId), { workspaceId, projectId });
      });
      if (member && !onlySocketId && lost.length + gained.length > 0)
        socket.emit('realtime:event', {
          resource: 'project',
          action: 'updated',
          workspaceId,
          actorId,
          ...stamp(),
        });
    }
  }

  /** Takes a tab out of a room, and tells the others there. */
  public leave(socket: AnySocket, room: string): void {
    socket.leave(room);
    socket.data.rooms.delete(room);
    if (connectionManager.leave(socket, room)) this.announcePresence(room);
  }

  /** Someone opened a card: from now on its board hears who has it open. */
  public linkCardToBoard(taskId: string, boardId: string): void {
    this.boardOfTaskRoom.set(taskRoom(taskId), boardRoom(boardId));
  }

  public announcePresence(room: string): void {
    const snapshot = connectionManager.snapshot(room);
    if (!snapshot) return;
    const board = this.boardOfTaskRoom.get(room);
    this.io?.to(board ? [room, board] : room).emit('presence:snapshot', snapshot);
    if (board && snapshot.users.length === 0) this.boardOfTaskRoom.delete(room);
  }

  /** Someone opening a board late still sees the cards that are already open. */
  public sendOpenCards(socket: AnySocket, boardId: string): void {
    this.boardOfTaskRoom.forEach((board, room) => {
      const snapshot = board === boardRoom(boardId) ? connectionManager.snapshot(room) : null;
      if (snapshot) socket.emit('presence:snapshot', snapshot);
    });
  }

  public emitNotification(notification: NotificationSummary): void {
    this.io?.to(userRoom(notification.userId)).emit('notification:event', notification);
  }
}

export const realtimeService = new RealtimeService();
