import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../../app.js';
import { TokenService } from '../../auth/services/token.service.js';
import { BoardService } from '../../boards/services/board.service.js';
import { ColumnModel } from '../../boards/models/column.model.js';
import { NotificationModel } from '../../notifications/models/notification.model.js';
import { ProjectService } from '../../projects/services/project.service.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { SubtaskModel } from '../models/subtask.model.js';
import { TaskActivityModel } from '../models/task-activity.model.js';
import { TaskModel } from '../models/task.model.js';
import { SubtaskRepository, TaskRepository } from '../repositories/task.repository.js';
import { TaskService } from './task.service.js';

const tokens = new TokenService();

const createUser = async (email: string, name = 'Test User'): Promise<UserDocument> =>
  UserModel.create({ name, email, password: 'secure-password' }) as Promise<UserDocument>;

const bearer = (user: UserDocument): string =>
  `Bearer ${tokens.generateAccessToken({ userId: user.id, email: user.email, role: 'user' })}`;

const createBoardWithColumns = async (user: UserDocument) => {
  const workspaceService = new WorkspaceService();
  const projectService = new ProjectService();
  const boardService = new BoardService();
  const workspace = await workspaceService.createWorkspace(user._id, {
    name: 'Acme',
    visibility: 'private',
  });
  const project = await projectService.createProject(
    new mongoose.Types.ObjectId(workspace.id),
    user._id,
    { name: 'Web', key: 'WEB', visibility: 'private' },
  );
  const board = await boardService.getProjectBoard(
    new mongoose.Types.ObjectId(project.id),
    user._id,
  );
  const columns = await ColumnModel.find({ boardId: board.id }).sort({ order: 1 });
  return { workspace, project, board, columns };
};

describe('Task and Subtask module', () => {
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

  it('creates, edits, archives, and restores tasks with activity', async () => {
    const user = await createUser('owner@example.com');
    const { columns } = await createBoardWithColumns(user);
    const service = new TaskService();
    const firstColumn = columns[0];
    if (!firstColumn) throw new Error('Expected default column');

    const task = await service.createTask(firstColumn._id, user._id, {
      title: 'Ship dashboard',
      description: null,
      priority: 'high',
      status: 'open',
      assigneeIds: [],
      labels: ['frontend'],
    });
    const edited = await service.updateTask(new mongoose.Types.ObjectId(task.id), user._id, {
      title: 'Ship Kanban dashboard',
    });
    const archived = await service.archiveTask(new mongoose.Types.ObjectId(task.id), user._id);
    const restored = await service.restoreTask(new mongoose.Types.ObjectId(task.id), user._id);
    const activity = await TaskActivityModel.findOne({ action: 'task.created' });

    expect(task.order).toBe(0);
    expect(edited.title).toBe('Ship Kanban dashboard');
    expect(archived.archived).toBe(true);
    expect(restored.archived).toBe(false);
    expect(activity?.taskId.toString()).toBe(task.id);
  });

  it('lists archived cards, and restores one into a column that is still there', async () => {
    const user = await createUser('owner@example.com');
    const { board, columns } = await createBoardWithColumns(user);
    const service = new TaskService();
    const boardId = new mongoose.Types.ObjectId(board.id);
    const [todo, progress] = columns;
    if (!todo || !progress) throw new Error('Expected default columns');
    const add = async (title: string) => {
      const task = await service.createTask(progress._id, user._id, {
        title,
        priority: 'medium',
        status: 'open',
        assigneeIds: [],
        labels: [],
      });
      return new mongoose.Types.ObjectId(task.id);
    };
    const titles = async () =>
      (await service.listArchivedTasks(boardId, user._id)).map((task) => task.title);
    const [first, second] = [await add('First'), await add('Second')];
    await add('Still open');
    expect(await titles()).toEqual([]);
    await service.archiveTask(second, user._id);
    await service.archiveTask(first, user._id);
    expect(await titles()).toEqual(['First', 'Second']);

    expect(await service.restoreTask(first, user._id)).toMatchObject({ columnId: progress.id });
    await ColumnModel.updateOne({ _id: progress._id }, { archived: true });
    expect(await service.restoreTask(second, user._id)).toMatchObject({
      archived: false,
      columnId: todo.id,
      // A place of its own there. It was the second card in its old column.
      order: 0,
    });
    expect(await titles()).toEqual([]);

    await service.archiveTask(second, user._id);
    await ColumnModel.updateMany({}, { archived: true });
    await expect(service.restoreTask(second, user._id)).rejects.toThrow('Add a column');
    expect(await titles()).toEqual(['Second']);
  });

  it('moves tasks within a column and across columns while preserving order', async () => {
    const user = await createUser('owner@example.com');
    const { board, columns } = await createBoardWithColumns(user);
    const service = new TaskService();
    const todo = columns[0];
    const progress = columns[1];
    if (!todo || !progress) throw new Error('Expected default columns');
    const first = await service.createTask(todo._id, user._id, {
      title: 'First',
      priority: 'medium',
      status: 'open',
      assigneeIds: [],
      labels: [],
    });
    const second = await service.createTask(todo._id, user._id, {
      title: 'Second',
      priority: 'medium',
      status: 'open',
      assigneeIds: [],
      labels: [],
    });

    const reordered = await service.reorderTasks(user._id, {
      boardId: board.id,
      columns: [
        { columnId: todo.id, taskIds: [second.id] },
        { columnId: progress.id, taskIds: [first.id] },
      ],
    });
    const moved = reordered.find((task) => task.id === first.id);
    const remaining = reordered.find((task) => task.id === second.id);

    expect(moved).toMatchObject({ columnId: progress.id, order: 0 });
    expect(remaining).toMatchObject({ columnId: todo.id, order: 0 });
  });

  it('only assigns active workspace members', async () => {
    const owner = await createUser('owner@example.com');
    const teammate = await createUser('teammate@example.com');
    const outsider = await createUser('outsider@example.com');
    const { workspace, columns } = await createBoardWithColumns(owner);
    const service = new TaskService();
    const firstColumn = columns[0];
    if (!firstColumn) throw new Error('Expected default column');
    const membership = await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: teammate._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    const base = { priority: 'medium', status: 'open', labels: [] } as const;

    await expect(
      service.createTask(firstColumn._id, owner._id, {
        ...base,
        title: 'Leaky',
        labels: [],
        assigneeIds: [outsider.id],
      }),
    ).rejects.toThrow('members who can see this project');

    const task = await service.createTask(firstColumn._id, owner._id, {
      ...base,
      title: 'Shared',
      labels: [],
      assigneeIds: [teammate.id],
      dueDate: '2026-01-02T12:00:00.000Z',
    });
    expect(task).toMatchObject({
      assigneeIds: [teammate.id],
      dueDate: '2026-01-02T12:00:00.000Z',
    });

    const taskId = new mongoose.Types.ObjectId(task.id);
    await expect(
      service.updateTask(taskId, owner._id, { assigneeIds: [teammate.id, outsider.id] }),
    ).rejects.toThrow('members who can see this project');

    // A task still assigned to someone who left the workspace must stay editable.
    await membership.deleteOne();
    const edited = await service.updateTask(taskId, owner._id, { assigneeIds: [teammate.id] });
    expect(edited.assigneeIds).toEqual([teammate.id]);
  });

  it('notifies assignees only about cards that changed column', async () => {
    const owner = await createUser('owner@example.com');
    const teammate = await createUser('teammate@example.com');
    const { workspace, board, columns } = await createBoardWithColumns(owner);
    const service = new TaskService();
    const [todo, progress] = columns;
    if (!todo || !progress) throw new Error('Expected default columns');
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: teammate._id,
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
    });
    const create = (title: string) =>
      service.createTask(todo._id, owner._id, {
        title,
        priority: 'medium',
        status: 'open',
        labels: [],
        assigneeIds: [teammate.id],
      });
    const moved = await create('Moved');
    const stays = await create('Stays');

    await service.reorderTasks(owner._id, {
      boardId: board.id,
      columns: [
        { columnId: todo.id, taskIds: [stays.id] },
        { columnId: progress.id, taskIds: [moved.id] },
      ],
    });

    const notified = await NotificationModel.find({ type: 'task_moved' });
    expect(notified.map((item) => item.taskId?.toString())).toEqual([moved.id]);
  });

  it('tells people once when a card becomes theirs or stops being theirs', async () => {
    const owner = await createUser('owner@example.com', 'Ada');
    const [bo, cy] = await Promise.all([
      createUser('bo@example.com', 'Bo'),
      createUser('cy@example.com', 'Cy'),
    ]);
    const { workspace, columns } = await createBoardWithColumns(owner);
    const [todo, progress] = columns;
    if (!todo || !progress) throw new Error('Expected default columns');
    await WorkspaceMemberModel.create(
      [bo, cy].map((user) => ({
        workspaceId: workspace.id,
        userId: user._id,
        role: 'member' as const,
        status: 'active' as const,
        joinedAt: new Date(),
      })),
    );
    const service = new TaskService();
    const card = await service.createTask(todo._id, owner._id, {
      title: 'Handover',
      priority: 'medium',
      status: 'open',
      labels: [],
      assigneeIds: [bo.id],
    });
    const cardId = new mongoose.Types.ObjectId(card.id);

    await service.updateTask(cardId, owner._id, { title: 'Hand over' });
    const updated = await service.updateTask(cardId, owner._id, {
      assigneeIds: [cy.id],
      columnId: progress.id,
    });

    expect(updated).toMatchObject({ assigneeIds: [cy.id], columnId: progress.id, order: 0 });
    const told = await NotificationModel.find().sort({ createdAt: 1 });
    expect(told.map((item) => [item.userId.toString(), item.type]).sort()).toEqual(
      [
        [bo.id, 'task_assigned'],
        [bo.id, 'task_unassigned'],
        [cy.id, 'task_assigned'],
      ].sort(),
    );
    expect(told.every((item) => item.message.includes('Ada'))).toBe(true);
    expect(await TaskActivityModel.countDocuments({ taskId: card.id })).toBe(3);
  });

  it('writes only the cards that changed place', async () => {
    const owner = await createUser('owner@example.com');
    const { board, columns } = await createBoardWithColumns(owner);
    const [todo, progress] = columns;
    if (!todo || !progress) throw new Error('Expected default columns');
    const service = new TaskService();
    const create = (title: string) =>
      service.createTask(todo._id, owner._id, {
        title,
        priority: 'medium',
        status: 'open',
        labels: [],
        assigneeIds: [],
      });
    const stays = await create('Stays');
    const leaves = await create('Leaves');
    const closesUp = await create('Closes up');

    const reordered = await service.reorderTasks(owner._id, {
      boardId: board.id,
      columns: [
        { columnId: todo.id, taskIds: [stays.id, closesUp.id] },
        { columnId: progress.id, taskIds: [leaves.id] },
      ],
    });

    const after = (id: string) => reordered.find((task) => task.id === id);
    expect(after(stays.id)).toEqual(stays);
    expect(after(closesUp.id)).toMatchObject({ columnId: todo.id, order: 1 });
    expect(after(leaves.id)).toMatchObject({ columnId: progress.id, order: 0 });
    const history = await TaskActivityModel.find({ action: 'task.moved' });
    expect(history.map((item) => [item.taskId.toString(), item.metadata])).toEqual([
      [leaves.id, { columnId: progress.id, order: 0 }],
    ]);
  });

  it('turns an outsider away before anything else, and changes nothing', async () => {
    const owner = await createUser('owner@example.com');
    const outsider = await createUser('outsider@example.com');
    const { project, columns } = await createBoardWithColumns(owner);
    const [todo] = columns;
    if (!todo) throw new Error('Expected default column');
    const service = new TaskService();
    const base = { priority: 'medium', status: 'open', labels: [] } as const;
    const card = await service.createTask(todo._id, owner._id, {
      ...base,
      labels: [],
      title: 'Private',
      assigneeIds: [],
    });
    const cardId = new mongoose.Types.ObjectId(card.id);
    const nowhere = new mongoose.Types.ObjectId().toString();

    // Each of these is also wrong in another way, which only a member may hear about.
    await expect(
      service.updateTask(cardId, outsider._id, { assigneeIds: [outsider.id], columnId: nowhere }),
    ).rejects.toThrow('Workspace access denied');
    await new ProjectService().archiveProject(new mongoose.Types.ObjectId(project.id), owner._id);
    await expect(
      service.createTask(todo._id, outsider._id, {
        ...base,
        labels: [],
        title: 'Leaky',
        assigneeIds: [outsider.id],
      }),
    ).rejects.toThrow('Workspace access denied');

    expect(await service.getTask(cardId, owner._id)).toEqual(card);
    expect(await TaskModel.countDocuments()).toBe(1);
  });

  it('manages subtasks independently', async () => {
    const user = await createUser('owner@example.com');
    const { columns } = await createBoardWithColumns(user);
    const service = new TaskService();
    const firstColumn = columns[0];
    if (!firstColumn) throw new Error('Expected default column');
    const task = await service.createTask(firstColumn._id, user._id, {
      title: 'Parent',
      priority: 'medium',
      status: 'open',
      assigneeIds: [],
      labels: [],
    });

    const subtask = await service.createSubtask(new mongoose.Types.ObjectId(task.id), user._id, {
      title: 'Checklist item',
      completed: false,
    });
    const completed = await service.updateSubtask(
      new mongoose.Types.ObjectId(subtask.id),
      user._id,
      {
        completed: true,
      },
    );
    await service.deleteSubtask(new mongoose.Types.ObjectId(subtask.id), user._id);

    expect(subtask.order).toBe(0);
    expect(completed.completed).toBe(true);
    expect(await SubtaskModel.findById(subtask.id)).toBeNull();
  });

  it('supports repositories', async () => {
    const user = await createUser('owner@example.com');
    const { workspace, project, board, columns } = await createBoardWithColumns(user);
    const tasks = new TaskRepository();
    const subtasks = new SubtaskRepository();
    const firstColumn = columns[0];
    if (!firstColumn) throw new Error('Expected default column');
    const task = await tasks.create({
      workspaceId: new mongoose.Types.ObjectId(workspace.id),
      projectId: new mongoose.Types.ObjectId(project.id),
      boardId: new mongoose.Types.ObjectId(board.id),
      columnId: firstColumn._id,
      title: 'Repository task',
      order: 0,
      reporterId: user._id,
      createdBy: user._id,
    });
    const subtask = await subtasks.create({
      taskId: task._id,
      title: 'Repository subtask',
      order: 0,
    });

    expect(await tasks.findById(task._id)).toBeTruthy();
    expect(await subtasks.findById(subtask._id)).toBeTruthy();
    expect(await tasks.nextOrder(firstColumn._id)).toBe(1);
    expect(await subtasks.nextOrder(task._id)).toBe(1);
  });

  it('validates API input and enforces permissions', async () => {
    const owner = await createUser('owner@example.com');
    const guest = await createUser('guest@example.com');
    const { workspace, board, columns } = await createBoardWithColumns(owner);
    const firstColumn = columns[0];
    if (!firstColumn) throw new Error('Expected default column');
    await WorkspaceMemberModel.create({
      workspaceId: workspace.id,
      userId: guest._id,
      role: 'guest',
      status: 'active',
      joinedAt: new Date(),
    });
    const app = createApp();

    await request(app)
      .post(`/api/columns/${firstColumn.id}/tasks`)
      .set('Authorization', bearer(owner))
      .send({ title: 'A' })
      .expect(400);

    await request(app)
      .post(`/api/columns/${firstColumn.id}/tasks`)
      .set('Authorization', bearer(guest))
      .send({ title: 'Guest task' })
      .expect(403);

    const created = await request(app)
      .post(`/api/columns/${firstColumn.id}/tasks`)
      .set('Authorization', bearer(owner))
      .send({ title: 'Owner task' })
      .expect(201);

    await request(app)
      .get(`/api/columns/${firstColumn.id}/tasks`)
      .set('Authorization', bearer(guest))
      .expect(200);

    await request(app)
      .post('/api/tasks/reorder')
      .set('Authorization', bearer(owner))
      .send({
        boardId: board.id,
        columns: [{ columnId: firstColumn.id, taskIds: [created.body.data.id] }],
      })
      .expect(200);

    expect(await TaskModel.findById(created.body.data.id)).toMatchObject({ order: 0 });
  });
});
