import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceService } from '../../workspaces/services/workspace.service.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import { BoardModel } from '../../boards/models/board.model.js';
import { ColumnModel } from '../../boards/models/column.model.js';
import { SubtaskModel } from '../../tasks/models/subtask.model.js';
import { TaskModel } from '../../tasks/models/task.model.js';
import { NotificationModel } from '../../notifications/models/notification.model.js';
import { notificationService } from '../../notifications/services/notification.service.js';
import { TaskCollaborationService } from '../../tasks/services/task-collaboration.service.js';
import { TaskService } from '../../tasks/services/task.service.js';
import { TeamService } from '../../workspaces/services/team.service.js';
import { ProjectModel } from '../models/project.model.js';
import { ProjectService } from './project.service.js';

const createUser = async (email: string, name = 'Test User'): Promise<UserDocument> =>
  UserModel.create({
    name,
    email,
    password: 'secure-password',
  }) as Promise<UserDocument>;

describe('ProjectService', () => {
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

  it('creates projects for workspace managers', async () => {
    const user = await createUser('owner@example.com');
    const workspaceService = new WorkspaceService();
    const projectService = new ProjectService();
    const workspace = await workspaceService.createWorkspace(user._id, {
      name: 'Acme',
      visibility: 'private',
    });

    const project = await projectService.createProject(
      new mongoose.Types.ObjectId(workspace.id),
      user._id,
      {
        name: 'Web Platform',
        key: 'web',
        visibility: 'private',
      },
    );

    expect(project.key).toBe('WEB');
    expect(project.workspaceId).toBe(workspace.id);
  });

  it('rejects duplicate project keys in the same workspace', async () => {
    const user = await createUser('owner@example.com');
    const workspaceService = new WorkspaceService();
    const projectService = new ProjectService();
    const workspace = await workspaceService.createWorkspace(user._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const workspaceId = new mongoose.Types.ObjectId(workspace.id);

    await projectService.createProject(workspaceId, user._id, {
      name: 'API',
      key: 'API',
      visibility: 'private',
    });

    await expect(
      projectService.createProject(workspaceId, user._id, {
        name: 'Another API',
        key: 'api',
        visibility: 'private',
      }),
    ).rejects.toThrow('Project key already exists');
  });

  it('allows members to view projects but not create them', async () => {
    const owner = await createUser('owner@example.com');
    const member = await createUser('member@example.com');
    const workspaceService = new WorkspaceService();
    const projectService = new ProjectService();
    const workspace = await workspaceService.createWorkspace(owner._id, {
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
    await projectService.createProject(workspaceId, owner._id, {
      name: 'Website',
      key: 'WEB',
      visibility: 'private',
    });

    const projects = await projectService.listProjects(workspaceId, member._id);
    await expect(
      projectService.createProject(workspaceId, member._id, {
        name: 'Mobile',
        key: 'MOB',
        visibility: 'private',
      }),
    ).rejects.toThrow('Project manager access required');

    expect(projects.map((project) => project.key).sort()).toEqual(['WEB']);
  });

  it('prevents updates to archived projects and restores them', async () => {
    const user = await createUser('owner@example.com');
    const workspaceService = new WorkspaceService();
    const projectService = new ProjectService();
    const workspace = await workspaceService.createWorkspace(user._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const project = await projectService.createProject(
      new mongoose.Types.ObjectId(workspace.id),
      user._id,
      {
        name: 'Operations',
        key: 'OPS',
        visibility: 'private',
      },
    );
    const projectId = new mongoose.Types.ObjectId(project.id);

    const archived = await projectService.archiveProject(projectId, user._id);
    await expect(
      projectService.updateProject(projectId, user._id, { name: 'Ops' }),
    ).rejects.toThrow('Archived projects cannot be modified');
    const restored = await projectService.restoreProject(projectId, user._id);

    expect(archived.status).toBe('archived');
    expect(restored.status).toBe('active');
    expect(await ProjectModel.countDocuments({ key: 'OPS' })).toBe(1);
  });

  it('deletes a project with its board and tasks, and nothing else', async () => {
    const user = await createUser('owner@example.com');
    const projectService = new ProjectService();
    const workspace = await new WorkspaceService().createWorkspace(user._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const kept = await projectService.createProject(
      new mongoose.Types.ObjectId(workspace.id),
      user._id,
      { name: 'Kept', key: 'KEPT', visibility: 'private' },
    );
    const doomed = await projectService.createProject(
      new mongoose.Types.ObjectId(workspace.id),
      user._id,
      { name: 'Doomed', key: 'DOOM', visibility: 'private' },
    );
    const tasks = new TaskService();
    for (const project of [kept, doomed]) {
      const board = await BoardModel.findOne({ projectId: project.id });
      if (!board) throw new Error('Expected default board');
      const column = await ColumnModel.findOne({ boardId: board._id });
      if (!column) throw new Error('Expected default column');
      const task = await tasks.createTask(column._id, user._id, {
        title: 'A task',
        priority: 'medium',
        status: 'open',
        assigneeIds: [],
        labels: [],
      });
      await tasks.createSubtask(new mongoose.Types.ObjectId(task.id), user._id, {
        title: 'A step',
        completed: false,
      });
    }

    await projectService.deleteProject(new mongoose.Types.ObjectId(doomed.id), user._id);

    expect((await ProjectModel.find()).map((project) => project.id)).toEqual([kept.id]);
    expect(await BoardModel.countDocuments()).toBe(1);
    expect(await ColumnModel.countDocuments()).toBe(4);
    expect(await TaskModel.countDocuments()).toBe(1);
    expect(await SubtaskModel.countDocuments()).toBe(1);
  });

  it('keeps a project inside its teams: lists, assignees, mentions and notifications', async () => {
    const owner = await createUser('owner@example.com', 'Ada');
    const [bo, cy] = [
      await createUser('bo@example.com', 'Bo'),
      await createUser('cy@example.com', 'Cy'),
    ];
    const workspace = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const workspaceId = new mongoose.Types.ObjectId(workspace.id);
    await WorkspaceMemberModel.create(
      [bo, cy].map((user) => ({
        workspaceId,
        userId: user._id,
        role: 'manager' as const,
        status: 'active' as const,
      })),
    );
    const createTeam = (name: string, memberIds: string[]) =>
      new TeamService().createTeam(workspaceId, owner._id, { name, memberIds });
    const [core, other] = [await createTeam('Core', [bo.id]), await createTeam('Other', [cy.id])];
    const projects = new ProjectService();
    const input = { name: 'Secret', key: 'SEC', visibility: 'private' as const };

    // A manager can't hide a project from themselves, nor share it with a team from elsewhere.
    await expect(
      projects.createProject(workspaceId, bo._id, { ...input, teamIds: [other.id] }),
    ).rejects.toThrow('at least one team you are in');
    await expect(
      projects.createProject(workspaceId, bo._id, { ...input, teamIds: [workspace.id] }),
    ).rejects.toThrow('Team not found');
    const project = await projects.createProject(workspaceId, bo._id, {
      ...input,
      teamIds: [core.id],
    });
    const projectId = new mongoose.Types.ObjectId(project.id);
    const sees = async (user: UserDocument) =>
      (await projects.listProjects(workspaceId, user._id)).map((item) => item.name);
    expect([await sees(owner), await sees(bo), await sees(cy)]).toEqual([
      ['Secret'],
      ['Secret'],
      [],
    ]);
    const told = async (user: UserDocument) =>
      (await notificationService.list(user._id, { page: 1, limit: 20 })).items.map(
        (item) => item.type,
      );
    expect([await told(owner), await told(cy)]).toEqual([['project_created'], []]);

    const column = await ColumnModel.findOne().sort({ order: 1 });
    if (!column) throw new Error('Expected default column');
    const card = { title: 'Plan', priority: 'medium', status: 'open', labels: [] } as const;
    const tasks = new TaskService();
    const create = (assigneeIds: string[]) =>
      tasks.createTask(column._id, bo._id, { ...card, labels: [], assigneeIds });
    await expect(create([cy.id])).rejects.toThrow('members who can see this project');
    const task = await create([owner.id]);
    const taskId = new mongoose.Types.ObjectId(task.id);
    await expect(tasks.updateTask(taskId, bo._id, { assigneeIds: [cy.id] })).rejects.toThrow(
      'members who can see this project',
    );
    const comment = await new TaskCollaborationService().createComment(taskId, bo._id, {
      content: '@Cy and @Ada have a look',
    });
    expect(comment.mentionedUserIds).toEqual([owner.id]);

    // Opened up, Cy hears of it. Closed again, it is as if it was never there.
    await projects.updateProject(projectId, owner._id, { teamIds: null });
    await tasks.updateTask(taskId, bo._id, { assigneeIds: [cy.id] });
    expect([await sees(cy), await told(cy)]).toEqual([['Secret'], ['task_assigned']]);
    await projects.updateProject(projectId, owner._id, { teamIds: [core.id] });
    expect([await sees(cy), await told(cy)]).toEqual([[], []]);
    expect(await notificationService.unreadCount(cy._id)).toEqual({ count: 0 });
    // Not with an id they kept, either.
    const kept = await NotificationModel.findOne({ userId: cy._id });
    if (!kept) throw new Error('Expected a notification');
    await expect(notificationService.markRead(cy._id, kept._id)).rejects.toThrow('not found');
    await expect(notificationService.deleteOne(cy._id, kept._id)).rejects.toThrow('not found');
    expect(await notificationService.markAllRead(cy._id)).toEqual({ updated: 0 });
    // A card they still hold can be edited by the team, without telling them.
    await tasks.archiveTask(taskId, bo._id);
    expect(await NotificationModel.countDocuments({ userId: cy._id })).toBe(1);
  });
});
