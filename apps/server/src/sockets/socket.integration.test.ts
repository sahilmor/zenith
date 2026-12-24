import type { NotificationSummary } from '@pm/types';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { TokenService } from '../features/auth/services/token.service.js';
import { WorkspaceMemberModel } from '../features/workspaces/models/workspace-member.model.js';
import { ColumnModel } from '../features/boards/models/column.model.js';
import { BoardService } from '../features/boards/services/board.service.js';
import { ProjectService } from '../features/projects/services/project.service.js';
import { TaskService } from '../features/tasks/services/task.service.js';
import { UserModel, type UserDocument } from '../features/users/models/user.model.js';
import { TeamService } from '../features/workspaces/services/team.service.js';
import { WorkspaceService } from '../features/workspaces/services/workspace.service.js';
import { initializeSocketServer } from './index.js';
import { realtimeService } from './realtime.service.js';

const tokens = new TokenService();

const createUser = async (email: string, name = 'Socket User'): Promise<UserDocument> =>
  UserModel.create({ name, email, password: 'secure-password' }) as Promise<UserDocument>;

const accessToken = (user: UserDocument): string =>
  tokens.generateAccessToken({ userId: user.id, email: user.email, role: 'user' });

const createTaskFixture = async (owner: UserDocument) => {
  const workspace = await new WorkspaceService().createWorkspace(owner._id, {
    name: 'Realtime',
    visibility: 'private',
  });
  const project = await new ProjectService().createProject(
    new mongoose.Types.ObjectId(workspace.id),
    owner._id,
    { name: 'Realtime Project', key: 'RTP', visibility: 'private' },
  );
  const board = await new BoardService().getProjectBoard(
    new mongoose.Types.ObjectId(project.id),
    owner._id,
  );
  const column = await ColumnModel.findOne({ boardId: board.id }).sort({ order: 1 });
  if (!column) throw new Error('Expected default column');
  const task = await new TaskService().createTask(column._id, owner._id, {
    title: 'Realtime Task',
    priority: 'medium',
    status: 'open',
    assigneeIds: [],
    labels: [],
  });
  return { workspace, task };
};

const waitForEvent = <T>(socket: ClientSocket, event: string): Promise<T> =>
  new Promise((resolve) => {
    socket.once(event, (payload: T) => resolve(payload));
  });

const emitWithAck = <T>(socket: ClientSocket, event: string, payload: T) =>
  new Promise<{ ok: boolean; message?: string }>((resolve) => {
    socket.emit(event, payload, resolve);
  });

describe('realtime socket server', () => {
  let mongo: MongoMemoryServer;
  let httpServer: HttpServer;
  let url: string;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      if (!httpServer?.listening) {
        resolve();
        return;
      }
      httpServer.close(() => resolve());
    });
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  const startSocketServer = async () => {
    httpServer = createServer(createApp());
    initializeSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const address = httpServer.address() as AddressInfo;
    url = `http://localhost:${address.port}`;
  };

  const connectClient = async (token: string): Promise<ClientSocket> => {
    const socket = createClient(url, {
      auth: { token },
      forceNew: true,
      reconnection: false,
      transports: ['websocket'],
    });
    await waitForEvent(socket, 'connect');
    return socket;
  };

  it('rejects invalid tokens', async () => {
    await startSocketServer();
    const socket = createClient(url, {
      auth: { token: 'invalid' },
      forceNew: true,
      reconnection: false,
      transports: ['websocket'],
    });

    const error = await waitForEvent<Error>(socket, 'connect_error');
    expect(error.message).toBe('Invalid or expired access token');
    socket.close();
  });

  it('joins authorized rooms and denies unauthorized rooms', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const outsider = await createUser('outsider@example.com');
    const { workspace } = await createTaskFixture(owner);

    const ownerSocket = await connectClient(accessToken(owner));
    const outsiderSocket = await connectClient(accessToken(outsider));

    await expect(
      emitWithAck(ownerSocket, 'room:join', { scope: 'workspace', id: workspace.id }),
    ).resolves.toEqual({ ok: true });
    await expect(
      emitWithAck(outsiderSocket, 'room:join', { scope: 'workspace', id: workspace.id }),
    ).resolves.toEqual({ ok: false, message: 'Room access denied' });

    ownerSocket.close();
    outsiderSocket.close();
  });

  it('broadcasts scoped realtime events only to joined authorized users', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const workspace = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Realtime',
      visibility: 'private',
    });
    const first = await connectClient(accessToken(owner));
    const second = await connectClient(accessToken(owner));
    await emitWithAck(first, 'room:join', { scope: 'workspace', id: workspace.id });
    await emitWithAck(second, 'room:join', { scope: 'workspace', id: workspace.id });

    const eventPromise = waitForEvent(second, 'realtime:event');
    realtimeService.emitMutation({
      resource: 'workspace',
      action: 'updated',
      workspaceId: workspace.id,
      actorId: owner.id,
      data: { name: 'Updated' },
    });

    await expect(eventPromise).resolves.toMatchObject({
      resource: 'workspace',
      action: 'updated',
      workspaceId: workspace.id,
    });

    first.close();
    second.close();
  });

  it('publishes presence snapshots', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const { workspace } = await createTaskFixture(owner);
    const first = await connectClient(accessToken(owner));
    const second = await connectClient(accessToken(owner));

    const presencePromise = waitForEvent(second, 'presence:snapshot');
    await emitWithAck(first, 'room:join', { scope: 'workspace', id: workspace.id });
    await emitWithAck(second, 'room:join', { scope: 'workspace', id: workspace.id });
    await expect(presencePromise).resolves.toMatchObject({
      scope: 'workspace',
      roomId: workspace.id,
    });

    first.close();
    second.close();
  });

  it('tells the board who has each card open', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com', 'Ada Owner');
    const { task } = await createTaskFixture(owner);
    const watcher = await connectClient(accessToken(owner));
    const editor = await connectClient(accessToken(owner));
    const cardSnapshots: { users: { name: string }[] }[] = [];
    watcher.on('presence:snapshot', (payload: { scope: string; roomId: string; users: [] }) => {
      if (payload.scope === 'task' && payload.roomId === task.id) cardSnapshots.push(payload);
    });
    await emitWithAck(watcher, 'room:join', { scope: 'board', id: task.boardId });

    await emitWithAck(editor, 'room:join', { scope: 'task', id: task.id });
    await expect
      .poll(() => cardSnapshots.at(-1)?.users.map((user) => user.name))
      .toEqual(['Ada Owner']);

    // Opening the board later still shows the card that is already open.
    const late = await connectClient(accessToken(owner));
    const seen: string[] = [];
    late.on('presence:snapshot', (payload: { scope: string }) => seen.push(payload.scope));
    await emitWithAck(late, 'room:join', { scope: 'board', id: task.boardId });
    await expect.poll(() => seen).toContain('task');

    await emitWithAck(editor, 'room:leave', { scope: 'task', id: task.id });
    await expect.poll(() => cardSnapshots.at(-1)?.users.length).toBe(0);

    watcher.close();
    editor.close();
    late.close();
  });

  it('delivers an event once to a client that joined several of its rooms', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const { workspace, task } = await createTaskFixture(owner);
    const client = await connectClient(accessToken(owner));
    await emitWithAck(client, 'room:join', { scope: 'workspace', id: workspace.id });
    await emitWithAck(client, 'room:join', { scope: 'task', id: task.id });
    await emitWithAck(client, 'room:join', { scope: 'board', id: task.boardId });

    const received: string[] = [];
    client.on('realtime:event', (event: { action: string }) => received.push(event.action));
    const taskId = new mongoose.Types.ObjectId(task.id);
    await new TaskService().updateTask(taskId, owner._id, { priority: 'high' });
    await new TaskService().archiveTask(taskId, owner._id);
    // The last event arrives after every copy of the first one.
    await expect.poll(() => received.at(-1)).toBe('archived');

    expect(received).toEqual(['updated', 'archived']);
    client.close();
  });

  it('names the tab a change was made in, and tells the other tabs of that person', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const { workspace, task } = await createTaskFixture(owner);
    const client = await connectClient(accessToken(owner));
    const post = (path: string, body: object) =>
      fetch(`${url}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken(owner)}`,
          'Content-Type': 'application/json',
          'x-tab-id': 'tab-1',
        },
        body: JSON.stringify(body),
      });

    // This tab is in no room but its owner's, as when they make their first workspace elsewhere.
    const madeWorkspace = waitForEvent(client, 'realtime:event');
    await post('/api/workspaces', { name: 'Second' });
    await expect(madeWorkspace).resolves.toMatchObject({ resource: 'workspace', tabId: 'tab-1' });

    await emitWithAck(client, 'room:join', { scope: 'workspace', id: workspace.id });
    const madeCard = waitForEvent(client, 'realtime:event');
    await post(`/api/columns/${task.columnId}/tasks`, { title: 'From a tab' });
    await expect(madeCard).resolves.toMatchObject({ resource: 'task', tabId: 'tab-1' });

    const heard: { resource: string; tabId?: string }[] = [];
    client.on('realtime:event', (event) => heard.push(event));
    await post(`/api/workspaces/${workspace.id}/projects`, { name: 'Third', key: 'THR' });
    await expect.poll(() => heard).toHaveLength(2);
    expect(heard.map(({ resource, tabId }) => [resource, tabId])).toEqual([
      ['project', 'tab-1'],
      ['project', 'tab-1'],
    ]);
    client.close();
  });

  it('stops sending workspace events to someone removed from it', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const member = await createUser('member@example.com');
    const { workspace, task } = await createTaskFixture(owner);
    const workspaceId = new mongoose.Types.ObjectId(workspace.id);
    const membership = await WorkspaceMemberModel.create({
      workspaceId,
      userId: member._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    const client = await connectClient(accessToken(member));
    await emitWithAck(client, 'room:join', { scope: 'workspace', id: workspace.id });
    await emitWithAck(client, 'room:join', { scope: 'task', id: task.id });

    const received: string[] = [];
    client.on('realtime:event', (event: { action: string }) => received.push(event.action));
    await new WorkspaceService().removeMember(workspaceId, owner._id, membership._id);
    await new TaskService().updateTask(new mongoose.Types.ObjectId(task.id), owner._id, {
      priority: 'high',
    });
    // Their own notifications still arrive, and after anything sent before them.
    const notified = waitForEvent(client, 'notification:event');
    realtimeService.emitNotification({ userId: member.id } as NotificationSummary);
    await notified;

    expect(received).toEqual(['removed']);
    client.close();
  });

  it('sends what happens in a project only to the people who may see it, from the moment they may', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const bo = await createUser('bo@example.com', 'Bo');
    const { workspace, task } = await createTaskFixture(owner);
    const workspaceId = new mongoose.Types.ObjectId(workspace.id);
    const projectId = new mongoose.Types.ObjectId(task.projectId);
    const taskId = new mongoose.Types.ObjectId(task.id);
    await WorkspaceMemberModel.create({
      workspaceId,
      userId: bo._id,
      role: 'member',
      status: 'active',
    });
    const teams = new TeamService();
    const team = await teams.createTeam(workspaceId, owner._id, { name: 'Core', memberIds: [] });
    const teamId = new mongoose.Types.ObjectId(team.id);
    const edit = () => new TaskService().updateTask(taskId, owner._id, { priority: 'high' });

    const client = await connectClient(accessToken(bo));
    const ownerClient = await connectClient(accessToken(owner));
    const join = (scope: string, id: string) => emitWithAck(client, 'room:join', { scope, id });
    await join('workspace', workspace.id);
    await join('board', task.boardId);
    await join('task', task.id);
    await emitWithAck(ownerClient, 'room:join', { scope: 'board', id: task.boardId });

    let heard: { resource: string; taskId?: string; projectId?: string }[] = [];
    let cardOpenBy = -1;
    client.on('realtime:event', (event) => heard.push(event));
    ownerClient.on('presence:snapshot', (event: { roomId: string; users: unknown[] }) => {
      if (event.roomId === task.id) cardOpenBy = event.users.length;
    });
    // Their own notifications arrive after anything sent before them.
    const heardSoFar = async () => {
      const notified = waitForEvent(client, 'notification:event');
      realtimeService.emitNotification({ userId: bo.id } as NotificationSummary);
      await notified;
      const events = heard;
      heard = [];
      return events;
    };

    await edit();
    expect(await heardSoFar()).toMatchObject([{ resource: 'task', taskId: task.id }]);

    await new ProjectService().updateProject(projectId, owner._id, { teamIds: [team.id] });
    await edit();
    // Only told to look again. Nothing says which project it was.
    const lost = await heardSoFar();
    expect(lost).toMatchObject([{ resource: 'project' }]);
    expect(lost[0]).not.toHaveProperty('projectId');
    await expect.poll(() => cardOpenBy).toBe(0);
    for (const [scope, id] of [
      ['project', task.projectId],
      ['board', task.boardId],
      ['task', task.id],
    ] as const)
      expect(await join(scope, id)).toMatchObject({ ok: false });
    heard = [];

    await teams.updateTeam(workspaceId, teamId, owner._id, { memberIds: [bo.id] });
    await edit();
    expect((await heardSoFar()).map((event) => event.resource)).toEqual([
      'team',
      'project',
      'task',
    ]);

    await teams.deleteTeam(workspaceId, teamId, owner._id);
    await edit();
    expect((await heardSoFar()).map((event) => event.resource)).toEqual(['team', 'project']);
    client.close();
    ownerClient.close();
  });

  it('stops sending a workspace to someone who switched to another one', async () => {
    await startSocketServer();
    const owner = await createUser('owner@example.com');
    const { workspace, task } = await createTaskFixture(owner);
    const client = await connectClient(accessToken(owner));
    await emitWithAck(client, 'room:join', { scope: 'workspace', id: workspace.id });
    await emitWithAck(client, 'room:leave', { scope: 'workspace', id: workspace.id });
    const received: string[] = [];
    client.on('realtime:event', (event: { action: string }) => received.push(event.action));
    await new TaskService().archiveTask(new mongoose.Types.ObjectId(task.id), owner._id);
    const notified = waitForEvent(client, 'notification:event');
    realtimeService.emitNotification({ userId: owner.id } as NotificationSummary);
    await notified;
    expect(received).toEqual([]);
    client.close();
  });
});
