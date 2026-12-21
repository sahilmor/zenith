import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../../app.js';
import { TokenService } from '../../auth/services/token.service.js';
import { BoardService } from '../../boards/services/board.service.js';
import { ColumnModel } from '../../boards/models/column.model.js';
import { ProjectService } from '../../projects/services/project.service.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { TaskService } from './task.service.js';
import { TaskCollaborationService } from './task-collaboration.service.js';
import { findMentionedUserIds } from '../utils/mentions.js';
import { CommentModel } from '../models/comment.model.js';
import { TaskActivityModel } from '../models/task-activity.model.js';
import { NotificationModel } from '../../notifications/models/notification.model.js';

const tokens = new TokenService();

const createUser = async (email: string, name = 'Test User'): Promise<UserDocument> =>
  UserModel.create({ name, email, password: 'secure-password' }) as Promise<UserDocument>;

const bearer = (user: UserDocument): string =>
  `Bearer ${tokens.generateAccessToken({ userId: user.id, email: user.email, role: 'user' })}`;

const createTaskFixture = async (user: UserDocument) => {
  const workspaceService = new WorkspaceService();
  const projectService = new ProjectService();
  const boardService = new BoardService();
  const taskService = new TaskService();
  const workspace = await workspaceService.createWorkspace(user._id, {
    name: 'Acme',
    visibility: 'private',
  });
  const project = await projectService.createProject(
    new mongoose.Types.ObjectId(workspace.id),
    user._id,
    { name: 'Web', key: 'WEB', visibility: 'private' },
  );
  const board = await boardService.createBoard(new mongoose.Types.ObjectId(project.id), user._id, {
    name: 'Delivery',
    isDefault: true,
  });
  const column = await ColumnModel.findOne({ boardId: board.id }).sort({ order: 1 });
  if (!column) throw new Error('Expected default column');
  const task = await taskService.createTask(column._id, user._id, {
    title: 'Collaborate',
    priority: 'medium',
    status: 'open',
    assigneeIds: [],
    labels: [],
  });
  return { workspace, project, board, column, task };
};

describe('Task collaboration module', () => {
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

  it('finds people mentioned by name', () => {
    const people = [
      { id: 'sam', name: 'Sam' },
      { id: 'sam-lee', name: 'Sam Lee' },
      { id: 'ada', name: 'Ada (Ops)' },
    ];
    expect(findMentionedUserIds('Over to @sam lee, please', people)).toEqual(['sam-lee']);
    expect(findMentionedUserIds('@Sam and @Ada (Ops)!', people)).toEqual(['sam', 'ada']);
    expect(findMentionedUserIds('@Samuel sam@example.com', people)).toEqual([]);
  });

  it('creates, edits, replies to and deletes comments', async () => {
    const user = await createUser('owner@example.com', 'Owner');
    const mentioned = await createUser('mentioned@example.com', 'Mia Mentioned');
    const outsider = await createUser('outsider@example.com', 'Oscar Outsider');
    const { workspace, task } = await createTaskFixture(user);
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: mentioned._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    const service = new TaskCollaborationService();
    const taskId = new mongoose.Types.ObjectId(task.id);

    const comment = await service.createComment(taskId, user._id, {
      content: 'Please check @Mia Mentioned and @Oscar Outsider',
    });
    const commentId = new mongoose.Types.ObjectId(comment.id);
    const reply = await service.createReply(commentId, mentioned._id, { content: 'On it' });
    const edited = await service.updateComment(commentId, user._id, {
      content: 'Please check again @Mia Mentioned',
    });

    expect(comment.mentionedUserIds).toEqual([mentioned.id]);
    expect(reply.parentCommentId).toBe(comment.id);
    expect(edited.editedAt).toBeTruthy();
    expect(await TaskActivityModel.findOne({ action: 'comment.added' })).toBeTruthy();
    // Editing does not notify the same person twice, and outsiders hear nothing.
    const mentions = await NotificationModel.find({ type: 'comment_mention' });
    expect(mentions.map((item) => item.userId.toString())).toEqual([mentioned.id]);
    expect(mentions[0]?.message).toBe('Owner mentioned you in a comment on Collaborate.');
    expect(await NotificationModel.countDocuments({ userId: outsider._id })).toBe(0);
    expect(await NotificationModel.countDocuments({ type: 'comment_reply' })).toBe(1);

    await expect(service.deleteComment(commentId, mentioned._id)).rejects.toThrow(
      'Only the comment author can change this comment',
    );
    await service.deleteComment(commentId, user._id);
    expect(await CommentModel.countDocuments({ taskId })).toBe(0);
  });

  it('validates API input and enforces authorization for collaboration', async () => {
    const owner = await createUser('owner@example.com');
    const guest = await createUser('guest@example.com');
    const { workspace, task } = await createTaskFixture(owner);
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: guest._id,
      role: 'guest',
      status: 'active',
      joinedAt: new Date(),
    });
    const app = createApp();

    await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Authorization', bearer(owner))
      .send({ content: '' })
      .expect(400);

    await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Authorization', bearer(guest))
      .send({ content: 'Guest comment' })
      .expect(403);

    const comment = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Authorization', bearer(owner))
      .send({ content: 'Owner comment' })
      .expect(201);

    await request(app)
      .post(`/api/comments/${comment.body.data.id}/replies`)
      .set('Authorization', bearer(owner))
      .send({ content: 'Reply' })
      .expect(201);

    await request(app)
      .get(`/api/tasks/${task.id}/activity`)
      .set('Authorization', bearer(owner))
      .expect(200);
  });
});
