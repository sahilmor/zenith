import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { AuthService } from '../../auth/services/auth.service.js';
import { TokenService } from '../../auth/services/token.service.js';
import { BoardService } from '../../boards/services/board.service.js';
import { ColumnModel } from '../../boards/models/column.model.js';
import { ProjectModel } from '../../projects/models/project.model.js';
import { ProjectService } from '../../projects/services/project.service.js';
import { TaskCollaborationService } from '../../tasks/services/task-collaboration.service.js';
import { TaskService } from '../../tasks/services/task.service.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { NotificationModel } from '../models/notification.model.js';
import { PushSubscriptionModel } from '../models/push-subscription.model.js';

vi.mock('web-push', async (original) => ({
  ...(await original<object>()),
  sendNotification: vi.fn(),
}));

const id = (value: string) => new mongoose.Types.ObjectId(value);
const endpoint = (device: string) => `https://fcm.googleapis.com/fcm/send/${device}`;
const keys = { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) };

describe('Push notifications', () => {
  let mongo: MongoMemoryServer;
  let ada: UserDocument;
  let grace: UserDocument;
  let projectId: string;
  let columnId: string;
  const app = createApp();
  const push = vi.mocked(sendNotification);

  /** What went out so far, as [device, message]. */
  const sent = () =>
    push.mock.calls.map(([device, message]) => [
      device.endpoint.split('/').pop(),
      JSON.parse(String(message)) as { title: string; body: string; url: string },
    ]);
  const devices = async () =>
    (await PushSubscriptionModel.find().sort({ endpoint: 1 })).map(
      (device) => `${device.userId.equals(ada._id) ? 'ada' : 'grace'} ${device.endpoint.slice(36)}`,
    );
  const call = (user: UserDocument, method: 'get' | 'put' | 'delete', body?: object) =>
    request(app)
      [method]('/api/notifications/push')
      .set(
        'Authorization',
        `Bearer ${new TokenService().generateAccessToken({ userId: user.id, email: user.email, role: 'user' })}`,
      )
      .send(body);
  const turnOn = (user: UserDocument, device: string) =>
    call(user, 'put', { endpoint: endpoint(device), keys }).expect(200);
  const give = (title: string, to: UserDocument) =>
    new TaskService().createTask(id(columnId), ada._id, {
      title,
      priority: 'medium',
      status: 'open',
      assigneeIds: [to.id as string],
      labels: [],
      dueDate: null,
    } as Parameters<TaskService['createTask']>[2]);
  /** Pushes are not waited for, so this gives one that should not be there the time to show up. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  beforeEach(async () => {
    const pair = generateVAPIDKeys();
    Object.assign(env, { VAPID_PUBLIC_KEY: pair.publicKey, VAPID_PRIVATE_KEY: pair.privateKey });
    push.mockReset().mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    const makeUser = (name: string) =>
      UserModel.create({
        name,
        email: `${name.toLowerCase()}@example.test`,
        password: 'Secure-password-1',
      }) as Promise<UserDocument>;
    [ada, grace] = [await makeUser('Ada'), await makeUser('Grace')];
    const workspace = await new WorkspaceService().createWorkspace(ada._id, {
      name: 'Studio',
      visibility: 'private',
    });
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: grace._id,
      role: 'member',
      status: 'active',
    });
    const project = await new ProjectService().createProject(id(workspace.id), ada._id, {
      name: 'Website',
      key: 'WEB',
      visibility: 'private',
    });
    projectId = project.id;
    const board = await new BoardService().getProjectBoard(id(projectId), ada._id);
    columnId = (await ColumnModel.findOne({ boardId: board.id }).sort({ order: 1 }))?.id ?? '';
  });

  afterEach(async () => {
    await settle();
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    Object.assign(env, { VAPID_PUBLIC_KEY: undefined, VAPID_PRIVATE_KEY: undefined });
    await mongoose.disconnect();
    await mongo.stop();
  });

  it("tells whoever was given a card, on each of their devices and nobody else's", async () => {
    await turnOn(ada, 'ada-laptop');
    await turnOn(grace, 'grace-phone');
    await turnOn(grace, 'grace-laptop');
    const card = await give('Fix the menu', grace);
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(2));
    const message = {
      title: 'Task assigned',
      body: 'Ada assigned you to Fix the menu.',
      url: `/dashboard/projects/${projectId}?taskId=${card.id}`,
    };
    expect(sent()).toEqual(
      expect.arrayContaining([
        ['grace-phone', message],
        ['grace-laptop', message],
      ]),
    );
    // Your own cards are no news to you.
    await give('My own card', ada);
    await settle();
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('tells about mentions and replies, and not about every move', async () => {
    const card = await give('Fix the menu', grace);
    await turnOn(ada, 'ada-laptop');
    await turnOn(grace, 'grace-phone');
    const comments = new TaskCollaborationService();
    const comment = await comments.createComment(id(card.id), ada._id, { content: 'Hi @Grace' });
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    await comments.createReply(id(comment.id), grace._id, { content: 'Hello' });
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(2));
    expect(
      sent().map(([device, message]) => [device, (message as { title: string }).title]),
    ).toEqual([
      ['grace-phone', 'You were mentioned'],
      ['ada-laptop', 'New reply'],
    ]);
    await new TaskService().archiveTask(id(card.id), ada._id);
    await settle();
    expect(await NotificationModel.exists({ type: 'task_archived' })).not.toBeNull();
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('says nothing about a project someone can no longer see', async () => {
    const card = await give('Fix the menu', grace);
    const comments = new TaskCollaborationService();
    const comment = await comments.createComment(id(card.id), grace._id, { content: 'Hello' });
    await turnOn(grace, 'grace-phone');
    await ProjectModel.updateOne({ _id: projectId }, { teamIds: [new mongoose.Types.ObjectId()] });
    await comments.createReply(id(comment.id), ada._id, { content: 'Hi @Grace' });
    await settle();
    expect(push).not.toHaveBeenCalled();
  });

  it('forgets a device whose push service says it is gone, and keeps one that only failed', async () => {
    for (const device of ['gone-404', 'gone-410', 'busy-503', 'fine-201'])
      await turnOn(grace, device);
    push.mockImplementation(async (device) => {
      const statusCode = Number(device.endpoint.slice(-3));
      if (statusCode === 201) return { statusCode, body: '', headers: {} };
      throw new WebPushError('Unexpected', statusCode, {}, '', device.endpoint);
    });
    await give('Fix the menu', grace);
    await vi.waitFor(async () =>
      expect(await devices()).toEqual(['grace busy-503', 'grace fine-201']),
    );
  });

  it('keeps each device for one person, who alone can remove it', async () => {
    await turnOn(ada, 'shared');
    await turnOn(grace, 'shared');
    expect(await devices()).toEqual(['grace shared']);
    await call(ada, 'delete', { endpoint: endpoint('shared') }).expect(200);
    expect(await devices()).toEqual(['grace shared']);
    await call(grace, 'delete', { endpoint: endpoint('shared') }).expect(200);
    expect(await devices()).toEqual([]);
  });

  it('stops on every device when a new password signs them out', async () => {
    await turnOn(ada, 'ada-laptop');
    await turnOn(grace, 'grace-phone');
    await new AuthService().changePassword(grace.id, {
      currentPassword: 'Secure-password-1',
      newPassword: 'Secure-password-2',
    });
    expect(await devices()).toEqual(['ada ada-laptop']);
  });

  it('only takes addresses of real push services', async () => {
    for (const address of [
      'http://fcm.googleapis.com/fcm/send/plain',
      'https://localhost/internal',
      'https://169.254.169.254/latest',
      'https://fcm.googleapis.com.evil.example/x',
      'https://evilgoogleapis.com/x',
    ])
      await call(grace, 'put', { endpoint: address, keys }).expect(400);
    for (const address of [
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://web.push.apple.com/x',
      'https://wns2-by3p.notify.windows.com/w/?token=x',
    ])
      await call(grace, 'put', { endpoint: address, keys }).expect(200);
  });

  it('is off without the keys', async () => {
    const { body } = await call(grace, 'get').expect(200);
    expect(body.data).toEqual({ publicKey: env.VAPID_PUBLIC_KEY });
    await turnOn(grace, 'grace-phone');
    Object.assign(env, { VAPID_PRIVATE_KEY: undefined });
    expect((await call(grace, 'get').expect(200)).body.data).toEqual({ publicKey: null });
    await give('Fix the menu', grace);
    await settle();
    expect(push).not.toHaveBeenCalled();
    expect(
      await NotificationModel.countDocuments({ userId: grace._id, type: 'task_assigned' }),
    ).toBe(1);
  });
});
