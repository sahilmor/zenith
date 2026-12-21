import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { TokenService } from '../../auth/services/token.service.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { NotificationModel } from '../models/notification.model.js';
import { notificationService } from './notification.service.js';

const tokens = new TokenService();

const createUser = async (email: string, name = 'Notify User'): Promise<UserDocument> =>
  UserModel.create({ name, email, password: 'secure-password' }) as Promise<UserDocument>;

const bearer = (user: UserDocument): string =>
  `Bearer ${tokens.generateAccessToken({ userId: user.id, email: user.email, role: 'user' })}`;

describe('Notification module', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  afterEach(async () => {
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  const createWorkspaceWith = async (owner: UserDocument, member: UserDocument) => {
    const workspace = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const workspaceId = new mongoose.Types.ObjectId(workspace.id);
    await WorkspaceMemberModel.create({
      workspaceId,
      userId: member._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    return workspaceId;
  };

  it('lists, counts, reads and deletes notifications for the owner only', async () => {
    const actor = await createUser('actor@example.com');
    const recipient = await createUser('recipient@example.com');
    const workspaceId = await createWorkspaceWith(actor, recipient);
    const input = { userId: recipient._id, actorId: actor._id, workspaceId, taskTitle: 'Launch' };
    const first = await notificationService.create({ ...input, type: 'task_assigned' });
    await notificationService.create({ ...input, type: 'task_moved' });
    await notificationService.create({ ...input, type: 'comment_reply' });
    if (!first) throw new Error('Expected notification');
    expect(first.message).toBe(`${actor.name} assigned you to Launch.`);
    const app = createApp();

    const page = await request(app)
      .get('/api/notifications?page=1&limit=2')
      .set('Authorization', bearer(recipient))
      .expect(200);
    expect(page.body.data).toMatchObject({ total: 3, hasMore: true });
    expect(page.body.data.items).toHaveLength(2);

    await request(app)
      .patch(`/api/notifications/${first.id}/read`)
      .set('Authorization', bearer(actor))
      .expect(404);
    await request(app)
      .patch(`/api/notifications/${first.id}/read`)
      .set('Authorization', bearer(recipient))
      .expect(200);
    const unread = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', bearer(recipient))
      .expect(200);
    expect(unread.body.data.count).toBe(2);

    await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', bearer(recipient))
      .expect(200);
    expect(await NotificationModel.countDocuments({ isRead: false })).toBe(0);

    await request(app)
      .delete(`/api/notifications/${first.id}`)
      .set('Authorization', bearer(actor))
      .expect(404);
    await request(app)
      .delete(`/api/notifications/${first.id}`)
      .set('Authorization', bearer(recipient))
      .expect(200);
    expect(await NotificationModel.countDocuments({})).toBe(2);
  });

  it('only notifies other people who are active in the workspace', async () => {
    const actor = await createUser('actor@example.com');
    const recipient = await createUser('recipient@example.com');
    const workspaceId = await createWorkspaceWith(actor, recipient);
    const input = { actorId: actor._id, workspaceId, taskTitle: 'Launch' };

    expect(
      await notificationService.create({ ...input, userId: actor._id, type: 'task_moved' }),
    ).toBeNull();
    await WorkspaceMemberModel.deleteOne({ userId: recipient._id });
    expect(
      await notificationService.create({ ...input, userId: recipient._id, type: 'task_moved' }),
    ).toBeNull();
    // An invitation is the one thing people outside the workspace are told about.
    expect(
      await notificationService.create({
        ...input,
        userId: recipient._id,
        type: 'workspace_invitation',
      }),
    ).not.toBeNull();
  });
});
