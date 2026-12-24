import type { EmailKind, NotificationType } from '@pm/types';
import type { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { captureError } from '../../error-tracking.js';
import { EmailService, type UpdateEmailInput } from '../../services/email.service.js';
import { logger } from '../../utils/logger.js';
import { NotificationModel } from '../notifications/models/notification.model.js';
import { ProjectModel, type ProjectDocument } from '../projects/models/project.model.js';
import { ProjectRepository } from '../projects/repositories/project.repository.js';
import { TaskModel } from '../tasks/models/task.model.js';
import { listOpenCards } from '../tasks/open-cards.js';
import { UserModel, type UserDocument } from '../users/models/user.model.js';
import { WorkspaceModel } from '../workspaces/models/workspace.model.js';
import { WorkspaceRepository } from '../workspaces/repositories/workspace.repository.js';
import { countEmail } from './email-count.model.js';
import { createStopToken } from './stop-token.js';

const minute = 60_000;
const roundEvery = 5 * minute;
/** Time to see something in Zenith first. What was read there is not emailed. */
const unreadFor = 5 * minute;
// ponytail: news that could not be sent for this long stays in Zenith only.
const newsWindow = 3 * 60 * minute;
/** The hours of someone's own day in which the morning email may go out. */
const morning = { from: 8, until: 12 };
// Resend's free plan sends 100 emails a day. The rest is for password resets and invites.
const maxPerDay = 60;
const maxPerPerson = 15;
const maxItems = 20;

const kindOf: Partial<Record<NotificationType, EmailKind>> = {
  task_assigned: 'assigned',
  comment_mention: 'mentioned',
  comment_reply: 'mentioned',
};

type Sender = Pick<EmailService, 'sendUpdate'>;
type Update = Pick<UpdateEmailInput, 'title' | 'summary' | 'items' | 'ctaLabel' | 'ctaUrl'>;

/** The day and hour it is for someone. Swedish writes dates as 2026-12-24 08:15. */
export const localTime = (now: Date, timeZone: string): { day: string; hour: number } => {
  const text = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(now);
  return { day: text.slice(0, 10), hour: Number(text.slice(11, 13)) };
};

const cardUrl = (projectId: unknown, taskId: unknown): string =>
  `${env.APP_URL}/dashboard/projects/${String(projectId)}?taskId=${String(taskId)}`;

/** The projects someone can open right now, by id. */
const openProjects = async (userId: Types.ObjectId): Promise<Map<string, ProjectDocument>> => {
  const memberships = await new WorkspaceRepository().listActiveMemberships(userId);
  const [ids, workspaceIds] = await Promise.all([
    new ProjectRepository().listVisibleIds(memberships),
    WorkspaceModel.distinct('_id', {
      _id: { $in: memberships.map((member) => member.workspaceId) },
      archived: false,
    }) as unknown as Promise<Types.ObjectId[]>,
  ]);
  const projects = (await ProjectModel.find({
    _id: { $in: ids },
    workspaceId: { $in: workspaceIds },
    status: 'active',
  }).select('name key')) as ProjectDocument[];
  return new Map(projects.map((project) => [project.id as string, project]));
};

/** Sends it, unless there were too many today. What fails does not count. */
const deliver = async (
  user: UserDocument,
  now: Date,
  sender: Sender,
  update: Update,
): Promise<void> => {
  const day = now.toISOString().slice(0, 10);
  const [person, everyone] = [`${day} ${user.id}`, `${day} everyone`];
  if ((await countEmail(person, 1)) > maxPerPerson) return;
  const sent = await countEmail(everyone, 1);
  if (sent > maxPerDay) {
    // Once a day is enough to know that it is time for a bigger plan.
    if (sent === maxPerDay + 1) captureError(new Error('No more update emails today'), {});
    return;
  }
  try {
    await sender.sendUpdate({
      ...update,
      to: user.email,
      name: user.name,
      stopUrl: `${env.APP_URL}/stop-emails?token=${createStopToken(user.id as string)}`,
    });
  } catch (error) {
    await Promise.all([countEmail(person, -1), countEmail(everyone, -1)]);
    throw error;
  }
};

/** Cards someone was given, mentions and replies, together in one email. */
const sendNews = async (user: UserDocument, now: Date, sender: Sender): Promise<void> => {
  const types = (Object.keys(kindOf) as NotificationType[]).filter((type) =>
    user.emails.some((kind) => kind === kindOf[type]),
  );
  if (types.length === 0) return;
  const unread = await NotificationModel.find({
    userId: user._id,
    isRead: false,
    emailedAt: null,
    type: { $in: types },
    createdAt: {
      $gte: new Date(now.getTime() - newsWindow),
      $lte: new Date(now.getTime() - unreadFor),
    },
  }).sort({ createdAt: 1 });
  if (unread.length === 0) return;

  // Only what still holds: they can open the project, and the card is there and still theirs.
  const [projects, cards] = await Promise.all([
    openProjects(user._id),
    TaskModel.find({ _id: { $in: unread.map((item) => item.taskId) }, archived: false }).select(
      'assigneeIds number',
    ),
  ]);
  const current = unread.filter((item) => {
    const card = cards.find(({ _id }) => _id.equals(item.taskId ?? ''));
    if (!card || !projects.has(String(item.projectId))) return false;
    return item.type !== 'task_assigned' || card.assigneeIds.some((id) => id.equals(user._id));
  });
  // Each is taken in one step, so two servers never send the same news. What does not fit in this
  // email is not taken, and goes in the next one.
  const taken = await Promise.all(
    current
      .slice(0, maxItems)
      .map((item) =>
        NotificationModel.findOneAndUpdate(
          { _id: item._id, emailedAt: null },
          { emailedAt: now },
          { timestamps: false },
        ),
      ),
  );
  const news = taken.filter((item) => item !== null);
  const [first] = news;
  if (!first) return;

  const only = news.length === 1;
  const project = projects.get(String(first.projectId));
  const number = cards.find(({ _id }) => _id.equals(first.taskId ?? ''))?.number;
  try {
    await deliver(user, now, sender, {
      title: only ? first.message.replace(/\.$/, '') : `${news.length} new things for you`,
      summary: only ? 'You have not read this in Zenith yet.' : 'You have not read these yet.',
      items: news.map((item) => ({
        // On its own, the title above has said it already.
        text: only ? `${project?.key}-${number} in ${project?.name}` : item.message,
        url: cardUrl(item.projectId, item.taskId),
      })),
      ctaLabel: only ? 'Open the card' : 'Open Zenith',
      ctaUrl: only ? cardUrl(first.projectId, first.taskId) : `${env.APP_URL}/dashboard`,
    });
  } catch (error) {
    await NotificationModel.updateMany(
      { _id: { $in: news.map((item) => item._id) } },
      { emailedAt: null },
      { timestamps: false },
    );
    throw error;
  }
};

/** One email a day with someone's cards that are late or due today. None if there are none. */
const sendMorning = async (user: UserDocument, now: Date, sender: Sender): Promise<void> => {
  if (!user.emails.includes('daily')) return;
  const { day, hour } = localTime(now, user.timeZone);
  if (hour < morning.from || hour >= morning.until || user.dailyEmailOn === day) return;
  // The day is taken first, in one step, so it is never sent twice.
  const { modifiedCount } = await UserModel.updateOne(
    { _id: user._id, dailyEmailOn: { $ne: day } },
    { dailyEmailOn: day },
    { timestamps: false },
  );
  if (modifiedCount === 0) return;
  try {
    const projects = await openProjects(user._id);
    const due = (
      await listOpenCards(
        [...projects.values()].map((project) => project._id),
        user._id,
      )
    )
      .flatMap((card) => (card.dueDate ? [{ ...card, due: card.dueDate.slice(0, 10) }] : []))
      .filter((card) => card.due <= day)
      .sort((one, other) => one.due.localeCompare(other.due));
    if (due.length === 0) return;

    const late = due.filter((card) => card.due < day).length;
    const today = due.length - late;
    const more = due.length - maxItems;
    await deliver(user, now, sender, {
      title: `Your cards: ${[late && `${late} late`, today && `${today} due today`]
        .filter(Boolean)
        .join(', ')}`,
      summary: `From all your projects.${
        more > 0 ? ` These are the first ${maxItems}, and My work has ${more} more.` : ''
      }`,
      items: due.slice(0, maxItems).map((card) => {
        const project = projects.get(card.projectId);
        const key = project && card.number ? `${project.key}-${card.number} ` : '';
        const when =
          card.due === day
            ? 'due today'
            : `was due ${new Date(card.due).toLocaleDateString('en-GB', {
                timeZone: 'UTC',
                day: 'numeric',
                month: 'short',
              })}`;
        return {
          text: `${key}${card.title} (${project?.name}, ${when})`,
          url: cardUrl(card.projectId, card.id),
        };
      }),
      ctaLabel: 'Open My work',
      ctaUrl: `${env.APP_URL}/dashboard/my-work`,
    });
  } catch (error) {
    await UserModel.updateOne({ _id: user._id }, { dailyEmailOn: null }, { timestamps: false });
    throw error;
  }
};

/** Sends everything that is due now. What fails is tried again in the next round. */
export const sendEmails = async (
  now = new Date(),
  sender: Sender = new EmailService(),
): Promise<void> => {
  const people = (await UserModel.find({
    emails: { $in: ['assigned', 'mentioned', 'daily'] satisfies EmailKind[] },
    // Never to an address nobody has confirmed.
    isVerified: true,
  }).select('+dailyEmailOn')) as UserDocument[];
  // ponytail: one person at a time; fine until a round takes minutes.
  for (const user of people)
    for (const send of [sendNews, sendMorning])
      await send(user, now, sender).catch((error: unknown) => {
        captureError(error, { route: send.name });
        logger.error('An update email was not sent', {
          userId: user.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
};

/**
 * Looks every few minutes, and right at the start: on a free plan the server sleeps when nobody
 * uses it, and the uptime check wakes it twice an hour.
 */
export const startEmailRounds = (): void => {
  if (env.NODE_ENV === 'production' && !new EmailService().isConfigured()) return;
  const round = async (): Promise<void> => {
    await sendEmails().catch((error: unknown) => captureError(error, { route: 'email round' }));
    setTimeout(() => void round(), roundEvery).unref();
  };
  void round();
};
