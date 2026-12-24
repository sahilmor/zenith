import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../../app.js';
import { TokenService } from '../../auth/services/token.service.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { ProjectService } from '../../projects/services/project.service.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { BoardModel } from '../models/board.model.js';
import { ColumnModel } from '../models/column.model.js';
import { TaskModel } from '../../tasks/models/task.model.js';
import { TaskService } from '../../tasks/services/task.service.js';
import type { UpdateColumnInput } from '../validation/board.validation.js';
import { BoardService } from './board.service.js';

const tokens = new TokenService();

const createUser = async (email: string, name = 'Test User'): Promise<UserDocument> =>
  UserModel.create({ name, email, password: 'secure-password' }) as Promise<UserDocument>;

const bearer = (user: UserDocument): string =>
  `Bearer ${tokens.generateAccessToken({ userId: user.id, email: user.email, role: 'user' })}`;

const createWorkspaceProject = async (user: UserDocument) => {
  const workspaceService = new WorkspaceService();
  const projectService = new ProjectService();
  const workspace = await workspaceService.createWorkspace(user._id, {
    name: 'Acme',
    visibility: 'private',
  });
  const project = await projectService.createProject(
    new mongoose.Types.ObjectId(workspace.id),
    user._id,
    { name: 'Web', key: 'WEB', visibility: 'private' },
  );
  return { workspace, project };
};

describe('Board and Column module', () => {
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

  it('gives every project one board with default columns', async () => {
    const user = await createUser('owner@example.com');
    const { project } = await createWorkspaceProject(user);
    const service = new BoardService();
    const projectId = new mongoose.Types.ObjectId(project.id);

    const board = await service.getProjectBoard(projectId, user._id);
    const again = await service.getProjectBoard(projectId, user._id);
    const columns = await ColumnModel.find({ boardId: board.id }).sort({ order: 1 });

    expect(again.id).toBe(board.id);
    expect(await BoardModel.countDocuments({ projectId })).toBe(1);
    expect(columns.map((column) => column.name)).toEqual(['Todo', 'In Progress', 'Review', 'Done']);
  });

  it('picks one board for older projects that have several, or none', async () => {
    const user = await createUser('owner@example.com');
    const { workspace, project } = await createWorkspaceProject(user);
    const service = new BoardService();
    const projectId = new mongoose.Types.ObjectId(project.id);
    const base = { workspaceId: workspace.id, projectId, createdBy: user._id };
    await BoardModel.deleteMany({ projectId });
    await BoardModel.create({ ...base, name: 'Archived', isDefault: true, archived: true });
    await BoardModel.create({ ...base, name: 'Oldest' });
    const preferred = await BoardModel.create({ ...base, name: 'Default', isDefault: true });

    expect((await service.getProjectBoard(projectId, user._id)).id).toBe(preferred.id);

    // Only archived boards left: a new active board is made rather than reopening one.
    await BoardModel.deleteMany({ projectId, archived: false });
    const replacement = await service.getProjectBoard(projectId, user._id);
    expect(await BoardModel.findById(replacement.id)).toMatchObject({ archived: false });

    await BoardModel.deleteMany({ projectId });
    const created = await service.getProjectBoard(projectId, user._id);
    expect(await ColumnModel.countDocuments({ boardId: created.id })).toBe(4);
  });

  it('answers with the project, its columns and its open cards at once', async () => {
    const user = await createUser('owner@example.com');
    const { project } = await createWorkspaceProject(user);
    const [todo] = await ColumnModel.find().sort({ order: 1 });
    const tasks = new TaskService();
    const add = (title: string) =>
      tasks.createTask(todo?._id as mongoose.Types.ObjectId, user._id, {
        title,
        priority: 'medium',
        status: 'open',
        assigneeIds: [],
        labels: [],
      });
    await add('First');
    const archived = await add('Archived');
    await add('Second');
    await tasks.archiveTask(new mongoose.Types.ObjectId(archived.id), user._id);

    const get = (path: string) =>
      request(createApp()).get(path).set('Authorization', bearer(user)).expect(200);
    const { data } = (await get(`/api/projects/${project.id}/board`)).body;

    expect(data.project).toEqual((await get(`/api/projects/${project.id}`)).body.data);
    expect(data.columns.map((column: { name: string }) => column.name)).toEqual([
      'Todo',
      'In Progress',
      'Review',
      'Done',
    ]);
    expect(data.tasks.map((task: { title: string }) => task.title)).toEqual(['First', 'Second']);
    // Reloading only the cards gives the same ones.
    expect((await get(`/api/boards/${data.id}/tasks`)).body.data).toEqual(data.tasks);
  });

  it('does not make a missing board for someone outside the workspace', async () => {
    const owner = await createUser('owner@example.com');
    const outsider = await createUser('outsider@example.com');
    const { project } = await createWorkspaceProject(owner);
    await BoardModel.deleteMany({});
    const projectId = new mongoose.Types.ObjectId(project.id);

    await expect(new BoardService().getProjectBoard(projectId, outsider._id)).rejects.toThrow(
      'Workspace access denied',
    );
    expect(await BoardModel.countDocuments()).toBe(0);
  });

  it('renames columns, and only archives them once they are empty', async () => {
    const user = await createUser('owner@example.com');
    const { project } = await createWorkspaceProject(user);
    const service = new BoardService();
    const board = await service.getProjectBoard(new mongoose.Types.ObjectId(project.id), user._id);
    const custom = await service.createColumn(new mongoose.Types.ObjectId(board.id), user._id, {
      name: 'QA',
      color: '#a855f7',
      limit: 3,
    });
    const columnId = new mongoose.Types.ObjectId(custom.id);
    const renamed = await service.updateColumn(columnId, user._id, { name: 'Quality' });
    expect(renamed.name).toBe('Quality');

    const tasks = new TaskService();
    const task = await tasks.createTask(columnId, user._id, {
      title: 'Still here',
      priority: 'medium',
      status: 'open',
      assigneeIds: [],
      labels: [],
    });
    await expect(service.deleteColumn(columnId, user._id)).rejects.toThrow(
      'Move or archive the tasks in this column first',
    );

    await tasks.archiveTask(new mongoose.Types.ObjectId(task.id), user._id);
    await service.deleteColumn(columnId, user._id);
    expect((await ColumnModel.findById(columnId))?.archived).toBe(true);
    expect(await TaskModel.countDocuments()).toBe(1);
  });

  it('keeps a done column done when it gets another name', async () => {
    const user = await createUser('owner@example.com');
    const { project } = await createWorkspaceProject(user);
    const boards = new BoardService();
    const { id, columns } = await boards.getProjectBoard(
      new mongoose.Types.ObjectId(project.id),
      user._id,
    );
    expect(columns.map((column) => column.done)).toEqual([false, false, false, true]);
    const [todo, , , last] = columns.map((column) => new mongoose.Types.ObjectId(column.id));
    if (!todo || !last) throw new Error('Columns missing');
    // As columns were stored before this was a setting: only the name tells.
    await ColumnModel.collection.updateMany({}, { $unset: { done: '' } });
    const boardId = new mongoose.Types.ObjectId(id);
    const listed = await boards.listColumns(boardId, user._id);
    expect(listed.map((column) => column.done)).toEqual([false, false, false, true]);

    const change = (columnId: mongoose.Types.ObjectId, input: UpdateColumnInput) =>
      boards.updateColumn(columnId, user._id, input);
    expect(await change(last, { name: 'Shipped' })).toMatchObject({ name: 'Shipped', done: true });
    expect(await change(last, { done: false })).toMatchObject({ name: 'Shipped', done: false });
    expect(await change(todo, { name: 'Backlog' })).toMatchObject({ done: false });
    expect(await change(todo, { name: 'Completed' })).toMatchObject({ done: true });
    // Set by hand, so other changes leave it alone, whatever the name.
    expect(await change(todo, { done: false })).toMatchObject({ name: 'Completed', done: false });
    expect(await change(todo, { limit: 5 })).toMatchObject({ limit: 5, done: false });
    expect(await change(todo, { name: 'Done' })).toMatchObject({ name: 'Done', done: false });
    expect(
      await boards.createColumn(boardId, user._id, { name: 'Live', done: true }),
    ).toMatchObject({ done: true });
  });

  it('lets members view the board but not manage its columns', async () => {
    const owner = await createUser('owner@example.com');
    const member = await createUser('member@example.com');
    const outsider = await createUser('outsider@example.com');
    const { workspace, project } = await createWorkspaceProject(owner);
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: member._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    const app = createApp();

    const board = await request(app)
      .get(`/api/projects/${project.id}/board`)
      .set('Authorization', bearer(member))
      .expect(200);
    const boardId = board.body.data.id as string;

    await request(app)
      .get(`/api/projects/${project.id}/board`)
      .set('Authorization', bearer(outsider))
      .expect(403);
    await request(app)
      .post(`/api/boards/${boardId}/columns`)
      .set('Authorization', bearer(member))
      .send({ name: 'QA' })
      .expect(403);
    await request(app)
      .post(`/api/boards/${boardId}/columns`)
      .set('Authorization', bearer(owner))
      .send({ name: 'QA', color: 'purple' })
      .expect(400);
  });
});
