import crypto from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { EmailSender } from '../../../services/email.service.js';
import { ProjectModel } from '../../projects/models/project.model.js';
import { UserModel, type UserDocument } from '../../users/models/user.model.js';
import { WorkspaceMemberModel } from '../models/workspace-member.model.js';
import { TeamService } from './team.service.js';
import { WorkspaceService } from './workspace.service.js';

const createUser = async (name: string): Promise<UserDocument> =>
  UserModel.create({
    name,
    email: `${name.toLowerCase()}@example.com`,
    password: 'secure-password',
    isVerified: true,
  }) as Promise<UserDocument>;

describe('TeamService', () => {
  let mongo: MongoMemoryServer;
  const teams = new TeamService();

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

  const setUp = async () => {
    const [owner, bo, cy] = await Promise.all([
      createUser('Owner'),
      createUser('Bo'),
      createUser('Cy'),
    ]);
    const { id } = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Acme',
      visibility: 'private',
    });
    const workspaceId = new mongoose.Types.ObjectId(id);
    await WorkspaceMemberModel.create(
      [bo, cy].map((user) => ({
        workspaceId,
        userId: user._id,
        role: 'member' as const,
        status: 'active' as const,
      })),
    );
    const teamsOf = async (user: UserDocument) =>
      (await WorkspaceMemberModel.findOne({ workspaceId, userId: user._id }))?.teamIds.map(String);
    return { owner, bo, cy, workspaceId, teamsOf };
  };

  it('keeps who is in a team up to date, and can be in several', async () => {
    const { owner, bo, cy, workspaceId, teamsOf } = await setUp();
    const frontend = await teams.createTeam(workspaceId, owner._id, {
      name: 'Frontend',
      memberIds: [bo.id],
    });
    const design = await teams.createTeam(workspaceId, owner._id, {
      name: 'Design',
      memberIds: [bo.id, cy.id],
    });
    expect(await teamsOf(bo)).toEqual([frontend.id, design.id]);

    const id = new mongoose.Types.ObjectId(design.id);
    await teams.updateTeam(workspaceId, id, owner._id, { name: 'Brand', memberIds: [cy.id] });
    expect(await teamsOf(bo)).toEqual([frontend.id]);
    expect(await teamsOf(cy)).toEqual([design.id]);
    const listed = await teams.listTeams(workspaceId, bo._id);
    expect(listed.map((team) => team.name)).toEqual(['Brand', 'Frontend']);

    // Another capital letter is still the same name, but a team may keep its own.
    await expect(
      teams.createTeam(workspaceId, owner._id, { name: 'frontend', memberIds: [] }),
    ).rejects.toThrow('There is already a team with this name');
    await teams.updateTeam(workspaceId, id, owner._id, { name: 'BRAND' });
  });

  it('is run by owners and admins only, inside their own workspace', async () => {
    const { owner, bo, workspaceId } = await setUp();
    const other = await setUpOther();
    const input = { name: 'Frontend', memberIds: [] };
    await expect(teams.createTeam(workspaceId, bo._id, input)).rejects.toThrow('manager access');
    await expect(teams.listTeams(workspaceId, other.owner._id)).rejects.toThrow('access denied');
    const id = new mongoose.Types.ObjectId(
      (await teams.createTeam(workspaceId, owner._id, input)).id,
    );
    await expect(teams.deleteTeam(workspaceId, id, bo._id)).rejects.toThrow('manager access');
    await expect(teams.deleteTeam(other.workspaceId, id, other.owner._id)).rejects.toThrow(
      'Team not found',
    );
  });

  const setUpOther = async () => {
    const owner = await createUser('Other');
    const { id } = await new WorkspaceService().createWorkspace(owner._id, {
      name: 'Other',
      visibility: 'private',
    });
    return { owner, workspaceId: new mongoose.Types.ObjectId(id) };
  };

  it('never opens a project to everyone when its last team is deleted', async () => {
    const { owner, bo, workspaceId, teamsOf } = await setUp();
    const team = await teams.createTeam(workspaceId, owner._id, {
      name: 'Finance',
      memberIds: [bo.id],
    });
    const base = { workspaceId, ownerId: owner._id, createdBy: owner._id };
    await ProjectModel.create([
      { ...base, name: 'Salaries', key: 'SAL', teamIds: [team.id] },
      { ...base, name: 'Website', key: 'WEB' },
    ]);

    await teams.deleteTeam(workspaceId, new mongoose.Types.ObjectId(team.id), owner._id);

    const projects = await ProjectModel.find().sort({ key: 1 });
    expect(projects.map((project) => project.teamIds?.length ?? null)).toEqual([0, null]);
    expect(await teamsOf(bo)).toEqual([]);
    expect(await teams.listTeams(workspaceId, owner._id)).toEqual([]);
  });

  it('puts someone in the teams they were invited to', async () => {
    const { owner, workspaceId, teamsOf } = await setUp();
    const links: string[] = [];
    const email = {
      sendWorkspaceInvitation: async ({ acceptUrl }: { acceptUrl: string }) => {
        links.push(acceptUrl);
      },
    } as unknown as EmailSender;
    const service = new WorkspaceService(undefined, undefined, email);
    const create = (name: string) =>
      teams.createTeam(workspaceId, owner._id, { name, memberIds: [] });
    const [design, gone] = [await create('Design'), await create('Gone')];
    const dee = await createUser('Dee');

    await expect(
      service.inviteMember(workspaceId, owner._id, {
        email: dee.email,
        role: 'member',
        teamIds: [crypto.randomBytes(12).toString('hex')],
      }),
    ).rejects.toThrow('Team not found in this workspace');
    expect(links).toEqual([]);

    const invitation = await service.inviteMember(workspaceId, owner._id, {
      email: dee.email,
      role: 'member',
      teamIds: [design.id, gone.id],
    });
    expect(invitation.teamIds).toEqual([design.id, gone.id]);
    await teams.deleteTeam(workspaceId, new mongoose.Types.ObjectId(gone.id), owner._id);
    await service.acceptInvitation(dee, new URL(links[0] ?? '').searchParams.get('token') ?? '');
    expect(await teamsOf(dee)).toEqual([design.id]);
  });
});
