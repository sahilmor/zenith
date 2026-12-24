import type { EmailKind } from '@pm/types';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import type { UpdateEmailInput } from '../../services/email.service.js';
import { TokenService } from '../auth/services/token.service.js';
import { BoardService } from '../boards/services/board.service.js';
import { ColumnModel } from '../boards/models/column.model.js';
import { NotificationModel } from '../notifications/models/notification.model.js';
import { ProjectModel } from '../projects/models/project.model.js';
import { ProjectService } from '../projects/services/project.service.js';
import { TaskService } from '../tasks/services/task.service.js';
import { UserModel, type UserDocument } from '../users/models/user.model.js';
import { WorkspaceMemberModel } from '../workspaces/models/workspace-member.model.js';
import { WorkspaceService } from '../workspaces/services/workspace.service.js';
import { countEmail } from './email-count.model.js';
import { localTime, sendEmails } from './email-rounds.js';

const id = (value: string) => new mongoose.Types.ObjectId(value);
const minutes = (count: number) => count * 60_000;

describe('Update emails', () => {
  let mongo: MongoMemoryServer;
  let ada: UserDocument;
  let grace: UserDocument;
  let projectId: string;
  let columnId: string;
  let sent: UpdateEmailInput[];
  let broken: boolean;
  const sender = {
    sendUpdate: async (input: UpdateEmailInput) => {
      if (broken) throw new Error('Resend is down');
      sent.push(input);
    },
  };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  beforeEach(async () => {
    sent = [];
    broken = false;
    const makeUser = (name: string) =>
      UserModel.create({
        name,
        email: `${name.toLowerCase()}@example.test`,
        password: 'Secure-password-1',
        isVerified: true,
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
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  const wants = (emails: EmailKind[], timeZone = 'UTC') =>
    UserModel.updateOne({ _id: grace._id }, { emails, timeZone });
  const give = (title: string, dueDate: Date | null = null) =>
    new TaskService().createTask(id(columnId), ada._id, {
      title,
      priority: 'medium',
      status: 'open',
      assigneeIds: [grace.id as string],
      labels: [],
      dueDate,
    } as Parameters<TaskService['createTask']>[2]);
  const roundIn = (wait: number) => sendEmails(new Date(Date.now() + wait), sender);

  it('emails nobody who did not ask for it', async () => {
    await give('Quiet');
    await roundIn(minutes(6));
    expect(sent).toEqual([]);
  });

  it('emails a card once, and only after it stayed unread for a while', async () => {
    await wants(['assigned']);
    const card = await give('Fix the menu');
    await roundIn(0);
    expect(sent).toEqual([]);
    // Two servers at the same moment, as during a deploy.
    await Promise.all([roundIn(minutes(6)), roundIn(minutes(6))]);
    await roundIn(minutes(12));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: 'grace@example.test',
      title: 'Ada assigned you to Fix the menu',
      items: [{ text: 'WEB-1 in Website' }],
      ctaUrl: expect.stringContaining(`/dashboard/projects/${projectId}?taskId=${card.id}`),
    });
  });

  it('puts what is new in one email, without what was read, undone or hidden since', async () => {
    await wants(['assigned']);
    await give('One');
    await give('Two');
    const read = await give('Read');
    const undone = await give('Undone');
    const archived = await give('Archived');
    await NotificationModel.updateOne({ taskId: read.id }, { isRead: true });
    await new TaskService().updateTask(id(undone.id), ada._id, { assigneeIds: [] });
    await new TaskService().archiveTask(id(archived.id), ada._id);
    await roundIn(minutes(6));
    expect(sent.map((email) => email.items.map((item) => item.text))).toEqual([
      ['Ada assigned you to One.', 'Ada assigned you to Two.'],
    ]);

    await give('Secret');
    await ProjectModel.updateOne({ _id: projectId }, { teamIds: [] });
    await roundIn(minutes(6));
    expect(sent).toHaveLength(1);
  });

  it('leaves what does not fit in one email for the next one', async () => {
    await wants(['assigned']);
    for (let count = 1; count <= 21; count += 1) await give(`Card ${count}`);
    await roundIn(minutes(6));
    await roundIn(minutes(11));
    await roundIn(minutes(16));
    expect(sent.map((email) => email.items.length)).toEqual([20, 1]);
  });

  it('tries again when sending fails, and stops at the limit for the day', async () => {
    await wants(['assigned']);
    await give('Try again');
    broken = true;
    await roundIn(minutes(6));
    broken = false;
    await roundIn(minutes(11));
    expect(sent).toHaveLength(1);

    const day = new Date(Date.now() + minutes(6)).toISOString().slice(0, 10);
    for (let count = 0; count < 60; count += 1) await countEmail(`${day} everyone`, 1);
    await give('One too many');
    await roundIn(minutes(6));
    expect(sent).toHaveLength(1);
  });

  it('sends one morning email in their own time zone, with only what is due', async () => {
    await wants(['daily'], 'Asia/Kolkata');
    await give('Late', new Date('2027-03-08T12:00:00Z'));
    await give('Today', new Date('2027-03-10T12:00:00Z'));
    await give('Tomorrow', new Date('2027-03-11T12:00:00Z'));
    await give('Whenever');
    // 7:59 there, then 8:01, later that morning, and the next afternoon.
    await sendEmails(new Date('2027-03-10T02:29:00Z'), sender);
    expect(sent).toEqual([]);
    const morning = new Date('2027-03-10T02:31:00Z');
    broken = true;
    await sendEmails(morning, sender);
    broken = false;
    await Promise.all([sendEmails(morning, sender), sendEmails(morning, sender)]);
    await sendEmails(new Date('2027-03-10T05:00:00Z'), sender);
    await sendEmails(new Date('2027-03-11T09:00:00Z'), sender);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.title).toBe('Your cards: 1 late, 1 due today');
    expect(sent[0]?.items.map((item) => item.text)).toEqual([
      'WEB-1 Late (Website, was due 8 Mar)',
      'WEB-2 Today (Website, due today)',
    ]);

    await ColumnModel.updateOne({ _id: columnId }, { done: true });
    await sendEmails(new Date('2027-03-12T03:00:00Z'), sender);
    expect(sent).toHaveLength(1);
  });

  it('knows the hour at midnight', () => {
    expect(localTime(new Date('2027-03-10T18:30:00Z'), 'Asia/Kolkata')).toEqual({
      day: '2027-03-11',
      hour: 0,
    });
  });

  it('keeps the choice, and turns it all off with the link in the email and no other', async () => {
    const app = createApp();
    const token = new TokenService().generateAccessToken({
      userId: grace.id as string,
      email: grace.email,
      role: 'user',
    });
    const save = (body: object) =>
      request(app).patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send(body);
    const saved = await save({ emails: ['assigned', 'daily'], timeZone: 'Asia/Kolkata' });
    expect(saved.body.data).toMatchObject({ name: 'Grace', emails: ['assigned', 'daily'] });
    expect((await save({ name: 'Grace H' })).body.data.emails).toEqual(['assigned', 'daily']);
    expect((await save({ emails: ['everything'] })).status).toBe(400);
    expect((await save({ timeZone: 'Mars/Base' })).status).toBe(400);

    await give('With a link');
    await roundIn(minutes(6));
    const code = new URL(sent[0]?.stopUrl ?? '').searchParams.get('token') ?? '';
    const stop = (value: string) =>
      request(app).post('/api/auth/stop-emails').send({ token: value });
    // Someone else's id with this code does nothing.
    expect((await stop(code.replace(grace.id as string, ada.id as string))).status).toBe(400);
    expect((await stop('nonsense')).status).toBe(400);
    expect((await UserModel.findById(grace._id))?.emails).toHaveLength(2);
    expect((await stop(code)).status).toBe(200);
    expect((await UserModel.findById(grace._id))?.emails).toEqual([]);
  });
});
