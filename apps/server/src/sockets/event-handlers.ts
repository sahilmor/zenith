import { createLimiter } from '../middleware/security.middleware.js';
import { connectionManager } from './connection-manager.js';
import { boardRoom, roomName, userRoom } from './rooms.js';
import { SocketAuthorizationService } from './authorization.service.js';
import type { AuthenticatedSocket, JoinRoomPayload, LeaveRoomPayload } from './socket.types.js';

const authorization = new SocketAuthorizationService();
// Joining a room reads the database several times. A busy tab joins a few dozen a minute.
const joinLimit = createLimiter(300, 60_000);

// Who has a card open is also told to its board, so the board can show it on the card.
// ponytail: in-memory, like connectionManager; move both to Redis if the server ever scales out.
const boardOfTaskRoom = new Map<string, string>();

const emitPresenceSnapshot = (socket: AuthenticatedSocket, room: string): void => {
  const snapshot = connectionManager.snapshot(room);
  if (!snapshot) return;
  const board = boardOfTaskRoom.get(room);
  socket.nsp.to(board ? [room, board] : room).emit('presence:snapshot', snapshot);
  if (board && snapshot.users.length === 0) boardOfTaskRoom.delete(room);
};

// Someone opening a board late still sees the cards that are already open.
const sendOpenCards = (socket: AuthenticatedSocket, board: string): void => {
  boardOfTaskRoom.forEach((taskBoard, taskRoom) => {
    const snapshot = taskBoard === board ? connectionManager.snapshot(taskRoom) : null;
    if (snapshot) socket.emit('presence:snapshot', snapshot);
  });
};

const isValidRoomPayload = (
  payload: JoinRoomPayload | LeaveRoomPayload,
): payload is JoinRoomPayload | LeaveRoomPayload =>
  Boolean(payload?.id) &&
  (payload.scope === 'workspace' ||
    payload.scope === 'project' ||
    payload.scope === 'board' ||
    payload.scope === 'task');

export const registerSocketHandlers = (socket: AuthenticatedSocket): void => {
  connectionManager.connect(socket);
  void socket.join(userRoom(socket.data.user.id));

  socket.on('room:join', (payload, ack) => {
    void (async () => {
      if (!isValidRoomPayload(payload)) {
        ack?.({ ok: false, message: 'Invalid room payload' });
        return;
      }
      if (joinLimit(socket.data.user.id)) {
        ack?.({ ok: false, message: 'Too many requests' });
        return;
      }

      const allowed = await authorization.canAccessRoom(
        payload.scope,
        payload.id,
        socket.data.user._id,
      );
      if (!allowed) {
        ack?.({ ok: false, message: 'Room access denied' });
        socket.emit('error', { message: 'Room access denied' });
        return;
      }

      const room = roomName(payload.scope, payload.id);
      const workspaceId = await authorization.getWorkspaceIdForRoom(payload.scope, payload.id);
      const joined = connectionManager.join(socket, room);
      if (joined) await socket.join(room);
      socket.data.joinedRooms.add(room);
      if (workspaceId) socket.data.roomWorkspaceIds.set(room, workspaceId.toString());
      if (payload.scope === 'task') {
        const boardId = await authorization.getTaskBoardId(payload.id);
        if (boardId) boardOfTaskRoom.set(room, boardRoom(boardId.toString()));
      }
      emitPresenceSnapshot(socket, room);
      if (payload.scope === 'board') sendOpenCards(socket, room);
      ack?.({ ok: true });
    })().catch(() => ack?.({ ok: false, message: 'Unable to join room' }));
  });

  socket.on('room:leave', (payload, ack) => {
    if (!isValidRoomPayload(payload)) {
      ack?.({ ok: false, message: 'Invalid room payload' });
      return;
    }

    const room = roomName(payload.scope, payload.id);
    const left = connectionManager.leave(socket, room);
    if (left) void socket.leave(room);
    socket.data.joinedRooms.delete(room);
    socket.data.roomWorkspaceIds.delete(room);
    emitPresenceSnapshot(socket, room);
    ack?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const rooms = connectionManager.disconnect(socket);
    rooms.forEach((room) => emitPresenceSnapshot(socket, room));
  });
};
