import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ColumnModel } from '../boards/models/column.model.js';
import { BoardService } from '../boards/services/board.service.js';
import { ProjectModel } from '../projects/models/project.model.js';
import { ProjectService } from '../projects/services/project.service.js';
import { UserModel, type UserDocument } from '../users/models/user.model.js';
import { WorkspaceService } from '../workspaces/services/workspace.service.js';
import { TaskModel } from './models/task.model.js';
import { numberOldTasks } from './number-old-tasks.js';
import { TaskService } from './services/task.service.js';

describe('card numbers', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  it('numbers new cards in order, and older cards once, oldest first', async () => {
    const owner = (await UserModel.create({
      name: 'Owner',
      email: 'owner@example.com',
      password: 'secure-password',
    })) as UserDocument;
    const workspace = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Numbers',
      visibility: 'private',
    });
    const project = await new ProjectService().createProject(
      new mongoose.Types.ObjectId(workspace.id),
      owner._id,
      { name: 'Website', key: 'WEB', visibility: 'private' },
    );
    const board = await new BoardService().getProjectBoard(
      new mongoose.Types.ObjectId(project.id),
      owner._id,
    );
    const column = await ColumnModel.findOne({ boardId: board.id });
    if (!column) throw new Error('Expected default column');
    const create = (title: string) =>
      new TaskService().createTask(column._id, owner._id, {
        title,
        priority: 'medium',
        status: 'open',
        assigneeIds: [],
        labels: [],
      });

    const first = await create('First card');
    const second = await create('Second card');
    expect([first.number, second.number]).toEqual([1, 2]);

    // Cards from before numbers existed: no number, and no counter on the project.
    await TaskModel.updateMany({}, { $unset: { number: 1 } });
    await ProjectModel.updateMany({}, { $unset: { taskCount: 1 } });
    expect(await numberOldTasks()).toBe(2);
    const byTitle = async (title: string) => (await TaskModel.findOne({ title }))?.number;
    expect([await byTitle('First card'), await byTitle('Second card')]).toEqual([1, 2]);

    expect((await create('Third card')).number).toBe(3);
    expect(await numberOldTasks()).toBe(0);
  });
});
