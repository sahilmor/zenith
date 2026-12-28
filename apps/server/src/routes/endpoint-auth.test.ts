import type { Express } from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { TokenService } from '../features/auth/services/token.service.js';
import { NotificationModel } from '../features/notifications/models/notification.model.js';
import { ProjectModel } from '../features/projects/models/project.model.js';
import { UserModel, type UserDocument } from '../features/users/models/user.model.js';
import { hashInvitationToken } from '../features/workspaces/invitation-token.js';
import { WorkspaceInvitationModel } from '../features/workspaces/models/workspace-invitation.model.js';
import { WorkspaceMemberModel } from '../features/workspaces/models/workspace-member.model.js';

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
interface Layer {
  readonly route?: { readonly path: string; readonly methods: Record<string, boolean> };
  readonly handle: { readonly stack?: readonly Layer[] };
  readonly regexp: RegExp;
}

/** Every route the app serves, read from Express itself so a new one can't be missed. */
const listRoutes = (stack: readonly Layer[], prefix = ''): string[] =>
  stack.flatMap((layer) => {
    if (layer.route) {
      const path = `${prefix}${layer.route.path}`.replace(/(.)\/$/, '$1');
      return Object.keys(layer.route.methods).map((method) => `${method} ${path}`);
    }
    if (!layer.handle.stack) return [];
    const mount = /^\^\\\/(.*?)\\\/\?\(\?=/.exec(layer.regexp.source)?.[1]?.replace(/\\\//g, '/');
    return listRoutes(layer.handle.stack, mount ? `${prefix}/${mount}` : prefix);
  });

// Open on purpose. Anything else must turn away someone who is not signed in.
const publicRoutes = new Set([
  'post /api/auth/signup',
  'post /api/auth/login',
  'post /api/auth/logout',
  'post /api/auth/refresh',
  'post /api/auth/forgot-password',
  'post /api/auth/reset-password',
  'post /api/auth/verify-email',
  // The code in the address came by email, and can only turn emails off.
  'post /api/auth/stop-emails',
  ...['', '/live', '/ready'].flatMap((path) => [`get /api/health${path}`, `get /health${path}`]),
]);

// Signed in, but about yourself: there is nobody else's data to reach.
const ownRoutes = new Set([
  'patch /api/auth/me',
  'post /api/auth/resend-verification',
  'post /api/auth/change-password',
  'get /api/notifications',
  'get /api/notifications/unread-count',
  'patch /api/notifications/read-all',
  'get /api/notifications/push',
  'put /api/notifications/push',
  'delete /api/notifications/push',
  'post /api/workspaces',
  'get /api/workspaces',
  // Shows who an invite is for. The token in the address is the secret, and came by email.
  'get /api/workspaces/invitations/:token',
]);

describe('auth on every endpoint', () => {
  let mongo: MongoMemoryServer;
  let app: Express;
  let routes: string[];
  const ids: Record<string, string> = {};
  const bodies: Record<string, object> = {};
  let outsider: UserDocument;

  const tokenFor = (user: UserDocument) =>
    new TokenService().generateAccessToken({ userId: user.id, email: user.email, role: 'user' });
  const makeUser = (email: string) =>
    UserModel.create({
      name: 'Some One',
      email,
      password: 'Secure-password-1',
      isVerified: true,
    }) as Promise<UserDocument>;
  const send = (route: string, token?: string) => {
    const [method, path] = route.split(' ') as [Method, string];
    const url = path.replace(/:(\w+)/g, (_match, name: string) => ids[name] ?? `missing-${name}`);
    const call = request(app)[method](url);
    if (token) call.set('Authorization', `Bearer ${token}`);
    return method === 'get' ? call : call.send(bodies[route] ?? {});
  };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    app = createApp();
    routes = listRoutes((app as unknown as { _router: { stack: Layer[] } })._router.stack);

    const owner = await makeUser('owner@example.test');
    outsider = await makeUser('outsider@example.test');
    const token = tokenFor(owner);
    const create = async (path: string, body: object): Promise<{ id: string }> => {
      const response = await request(app)
        .post(path)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
      expect(response.status, path).toBeLessThan(300);
      return response.body.data;
    };
    const read = async <T>(path: string): Promise<T> =>
      (await request(app).get(path).set('Authorization', `Bearer ${token}`)).body.data;

    ids.workspaceId = (await create('/api/workspaces', { name: 'Private team' })).id;
    ids.projectId = (
      await create(`/api/workspaces/${ids.workspaceId}/projects`, { name: 'Secret', key: 'SEC' })
    ).id;
    ids.boardId = (await read<{ id: string }>(`/api/projects/${ids.projectId}/board`)).id;
    ids.columnId =
      (await read<{ id: string }[]>(`/api/boards/${ids.boardId}/columns`))[0]?.id ?? '';
    ids.taskId = (await create(`/api/columns/${ids.columnId}/tasks`, { title: 'Secret card' })).id;
    ids.subtaskId = (await create(`/api/tasks/${ids.taskId}/subtasks`, { title: 'Step' })).id;
    ids.commentId = (await create(`/api/tasks/${ids.taskId}/comments`, { content: 'Hush' })).id;
    await create(`/api/workspaces/${ids.workspaceId}/invitations`, { email: 'new@example.test' });
    // The real code is only in the email, so give the invite one that is known here.
    ids.token = 'ab'.repeat(32);
    await WorkspaceInvitationModel.updateOne({}, { token: hashInvitationToken(ids.token) });
    ids.memberId = (await WorkspaceMemberModel.findOne({ userId: owner._id }))?.id ?? '';
    ids.notificationId = (
      await NotificationModel.create({
        userId: owner._id,
        workspaceId: ids.workspaceId,
        actorId: outsider._id,
        type: 'task_assigned',
        title: 'For the owner',
        message: 'For the owner',
      })
    ).id;

    ids.teamId = (
      await create(`/api/workspaces/${ids.workspaceId}/teams`, { name: 'Inner circle' })
    ).id;

    // Valid bodies, so what turns the outsider away is the permission check and not validation.
    Object.assign(bodies, {
      'post /api/workspaces/invitations/accept': { token: ids.token },
      'post /api/workspaces/:workspaceId/projects': { name: 'Mine now', key: 'MINE' },
      'patch /api/workspaces/:workspaceId': { name: 'Mine now' },
      'post /api/workspaces/:workspaceId/invitations': { email: 'friend@example.test' },
      'patch /api/workspaces/:workspaceId/members/:memberId': { role: 'guest' },
      'post /api/workspaces/:workspaceId/teams': { name: 'Mine now' },
      'patch /api/workspaces/:workspaceId/teams/:teamId': { name: 'Mine now' },
      'patch /api/projects/:projectId': { name: 'Mine now' },
      'post /api/boards/:boardId/columns': { name: 'Mine now' },
      'patch /api/columns/:columnId': { name: 'Mine now' },
      'post /api/columns/:columnId/tasks': { title: 'Mine now' },
      'post /api/tasks/reorder': {
        boardId: ids.boardId,
        columns: [{ columnId: ids.columnId, taskIds: [ids.taskId] }],
      },
      'patch /api/tasks/:taskId': { title: 'Mine now' },
      'post /api/tasks/:taskId/subtasks': { title: 'Mine now' },
      'post /api/tasks/:taskId/comments': { content: 'Mine now' },
      'patch /api/subtasks/:subtaskId': { title: 'Mine now' },
      'patch /api/comments/:commentId': { content: 'Mine now' },
      'post /api/comments/:commentId/replies': { content: 'Mine now' },
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(50);
    for (const known of [...publicRoutes, ...ownRoutes]) expect(routes).toContain(known);
  });

  it('answers 401 without a token, and with a made-up one', async () => {
    const open: string[] = [];
    for (const route of routes.filter((item) => !publicRoutes.has(item)))
      for (const token of [undefined, 'made.up.token']) {
        const { status } = await send(route, token);
        if (status !== 401) open.push(`${route} gave ${status} with ${token ?? 'no token'}`);
      }
    expect(open).toEqual([]);
  });

  it("keeps a signed-in stranger out of someone else's workspace", async () => {
    const token = tokenFor(outsider);
    const open: string[] = [];
    for (const route of routes.filter((item) => !publicRoutes.has(item) && !ownRoutes.has(item))) {
      const { status } = await send(route, token);
      if (status !== 403 && status !== 404) open.push(`${route} gave ${status}`);
    }
    expect(open).toEqual([]);
    // Turned away for being someone else, and not because the code is wrong.
    expect((await send('post /api/workspaces/invitations/accept', token)).status).toBe(403);
  });

  it('hides everything in a project from a manager who is not in its team', async () => {
    const manager = await makeUser('manager@example.test');
    await WorkspaceMemberModel.create({
      workspaceId: ids.workspaceId ?? '',
      userId: manager._id,
      role: 'manager',
      status: 'active',
    });
    const token = tokenFor(manager);
    const inProject = routes.filter(
      (route) =>
        /:(project|board|column|task|subtask|comment)Id/.test(route) || /reorder/.test(route),
    );
    expect(inProject.length).toBeGreaterThan(25);
    // Can see it, so what follows is about the team and nothing else.
    expect((await send('get /api/tasks/:taskId', token)).status).toBe(200);

    await ProjectModel.updateOne({ _id: ids.projectId }, { teamIds: [ids.teamId] });
    const open: string[] = [];
    for (const route of inProject) {
      const { status, text } = await send(route, token);
      // Not found rather than forbidden: that it exists is hidden too.
      if (status !== 404 || /secret|hush/i.test(text)) open.push(`${route} gave ${status}`);
    }
    expect(open).toEqual([]);
    const listed = await send('get /api/workspaces/:workspaceId/projects', token);
    expect(listed.body.data).toEqual([]);

    await WorkspaceMemberModel.updateOne({ userId: manager._id }, { teamIds: [ids.teamId] });
    expect((await send('get /api/tasks/:taskId', token)).status).toBe(200);
    await ProjectModel.updateOne({ _id: ids.projectId }, { teamIds: null });
  });

  it('turns away database operators and script-shaped ids', async () => {
    const login = { email: { $ne: null }, password: { $ne: null } };
    expect((await request(app).post('/api/auth/login').send(login)).status).toBe(400);
    const token = tokenFor(outsider);
    const odd = await request(app)
      .get('/api/tasks/%7B%22$ne%22:null%7D')
      .set('Authorization', `Bearer ${token}`);
    expect(odd.status).toBe(400);
  });

  // Without this header the site can't tell a sleeping server from a lost connection.
  it('lets the site open the health pages without CORS, and nothing else', async () => {
    const policy = async (path: string) =>
      (await request(app).get(path)).headers['cross-origin-resource-policy'];
    expect(await policy('/health/live')).toBe('cross-origin');
    expect(await policy('/api/workspaces')).toBe('same-origin');
  });
});
