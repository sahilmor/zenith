import { createLimiter } from '../middleware/security.middleware.js';
import { connectionManager } from './connection-manager.js';
import { audienceRoom, roomName, userRoom } from './rooms.js';
import { SocketAuthorizationService } from './authorization.service.js';
import { realtimeService } from './realtime.service.js';
import type { AuthenticatedSocket, JoinRoomPayload, LeaveRoomPayload } from './socket.types.js';

const authorization = new SocketAuthorizationService();
// Joining a room reads the database several times. A busy tab joins a few dozen a minute.
const joinLimit = createLimiter(300, 60_000);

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

      const { scope, id } = payload;
      const place = await authorization.authorize(scope, id, socket.data.user._id);
      if (!place) {
        ack?.({ ok: false, message: 'Room access denied' });
        socket.emit('error', { message: 'Room access denied' });
        return;
      }

      const room = roomName(scope, id);
      const workspaceId = place.workspaceId.toString();
      connectionManager.join(socket, room);
      void socket.join(room);
      socket.data.rooms.set(room, { workspaceId, projectId: place.projectId?.toString() ?? null });
      if (place.boardId) realtimeService.linkCardToBoard(id, place.boardId.toString());
      realtimeService.announcePresence(room);
      if (scope === 'board') realtimeService.sendOpenCards(socket, id);
      if (scope === 'workspace')
        await realtimeService.syncAccess(workspaceId, socket.data.user.id, socket.id);
      ack?.({ ok: true });
    })().catch(() => ack?.({ ok: false, message: 'Unable to join room' }));
  });

  socket.on('room:leave', (payload, ack) => {
    if (!isValidRoomPayload(payload)) {
      ack?.({ ok: false, message: 'Invalid room payload' });
      return;
    }

    const { scope, id } = payload;
    realtimeService.leave(socket, roomName(scope, id));
    // The rooms the server put them in when they opened this workspace.
    if (scope === 'workspace')
      for (const [room, place] of [...socket.data.rooms])
        if (place.workspaceId === id && place.projectId && room === audienceRoom(place.projectId))
          realtimeService.leave(socket, room);
    ack?.({ ok: true });
  });

  socket.on('disconnect', () => {
    connectionManager.disconnect(socket).forEach((room) => realtimeService.announcePresence(room));
  });
};
