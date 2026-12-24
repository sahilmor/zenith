import type {
  NotificationSummary,
  PresenceSnapshotPayload,
  RealtimeMutationPayload,
} from '@pm/types';
import type { Socket } from 'socket.io';
import type { AuthenticatedUser } from '../types/auth.js';

export type RealtimeRoomScope = 'workspace' | 'project' | 'board' | 'task';

export interface JoinRoomPayload {
  readonly scope: RealtimeRoomScope;
  readonly id: string;
}

export interface LeaveRoomPayload {
  readonly scope: RealtimeRoomScope;
  readonly id: string;
}

export interface ServerToClientEvents {
  'presence:snapshot': (payload: PresenceSnapshotPayload) => void;
  'realtime:event': (payload: RealtimeMutationPayload) => void;
  'notification:event': (payload: NotificationSummary) => void;
  error: (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  'room:join': (payload: JoinRoomPayload, ack?: (response: SocketAck) => void) => void;
  'room:leave': (payload: LeaveRoomPayload, ack?: (response: SocketAck) => void) => void;
}

export interface SocketAck {
  readonly ok: boolean;
  readonly message?: string;
}

export interface RoomPlace {
  readonly workspaceId: string;
  readonly projectId: string | null;
}

export interface SocketData {
  user: AuthenticatedUser;
  profile: {
    readonly name: string;
    readonly email: string;
    readonly avatar: string | null;
  };
  /** The rooms someone is in, and what each belongs to: enough to take them out again. */
  rooms: Map<string, RoomPlace>;
}

export type AuthenticatedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  never,
  SocketData
>;
