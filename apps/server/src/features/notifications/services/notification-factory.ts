import type { EmailKind, NotificationType } from '@pm/types';

/** What people also hear outside Zenith, by email or on their device, and under which choice. */
export const kindOf: Partial<Record<NotificationType, EmailKind>> = {
  task_assigned: 'assigned',
  comment_mention: 'mentioned',
  comment_reply: 'mentioned',
};

export const cardPath = (projectId: unknown, taskId: unknown): string =>
  `/dashboard/projects/${String(projectId)}?taskId=${String(taskId)}`;

export interface NotificationFactoryInput {
  readonly type: NotificationType;
  readonly actorName?: string;
  readonly taskTitle?: string;
  readonly workspaceName?: string;
  readonly projectName?: string;
}

export const createNotificationContent = (
  input: NotificationFactoryInput,
): { title: string; message: string } => {
  const actor = input.actorName ?? 'Someone';
  const task = input.taskTitle ?? 'a task';
  const workspace = input.workspaceName ?? 'a workspace';
  const project = input.projectName ?? 'a project';

  const content: Record<NotificationType, [title: string, message: string]> = {
    task_assigned: ['Task assigned', `${actor} assigned you to ${task}.`],
    task_unassigned: ['Task unassigned', `${actor} removed you from ${task}.`],
    task_moved: ['Task moved', `${actor} moved ${task}.`],
    task_archived: ['Task archived', `${actor} archived ${task}.`],
    task_restored: ['Task restored', `${actor} restored ${task}.`],
    comment_mention: ['You were mentioned', `${actor} mentioned you in a comment on ${task}.`],
    comment_reply: ['New reply', `${actor} replied to your comment on ${task}.`],
    workspace_invitation: ['Workspace invitation', `${actor} invited you to ${workspace}.`],
    workspace_role_changed: ['Role changed', `${actor} changed your role in ${workspace}.`],
    project_created: ['Project created', `${actor} created ${project}.`],
  };
  const [title, message] = content[input.type];
  return { title, message };
};
