import { fromDateInput, toDateInput } from './due-date';
import type { CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from './types';

/** Form state shared by the create dialog and the details drawer. */
export interface TaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeIds: string[];
  dueDate: string;
  labels: string;
}

export const emptyTaskDraft: TaskDraft = {
  title: '',
  description: '',
  priority: 'medium',
  assigneeIds: [],
  dueDate: '',
  labels: '',
};

export const toTaskDraft = (task: Task): TaskDraft => ({
  title: task.title,
  description: task.description ?? '',
  priority: task.priority,
  assigneeIds: task.assigneeIds,
  dueDate: toDateInput(task.dueDate),
  labels: task.labels.join(', '),
});

/** "Design, Launch" as separate labels, each once. */
export const splitLabels = (typed: string): string[] => [
  ...new Set(
    typed
      .split(',')
      .map((label) => label.trim())
      .filter(Boolean),
  ),
];

export const toTaskInput = (draft: TaskDraft) =>
  ({
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    priority: draft.priority,
    assigneeIds: draft.assigneeIds,
    dueDate: fromDateInput(draft.dueDate),
    labels: splitLabels(draft.labels),
  }) satisfies CreateTaskInput;

export const changedTaskInput = (task: Task, draft: TaskDraft): UpdateTaskInput => {
  const before = toTaskInput(toTaskDraft(task));
  const after = toTaskInput(draft);
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(before[key as keyof typeof before]),
    ),
  );
};

export const draftFieldNames: Record<keyof TaskDraft, string> = {
  title: 'title',
  description: 'description',
  priority: 'priority',
  assigneeIds: 'assignees',
  dueDate: 'due date',
  labels: 'labels',
};

/** Fields changed here that someone else also changed, to something else, since the card was opened. */
export const clashingFields = (opened: Task, live: Task, draft: TaskDraft): (keyof TaskDraft)[] => {
  const mine = changedTaskInput(opened, draft) as Record<string, unknown>;
  const theirs = changedTaskInput(opened, toTaskDraft(live)) as Record<string, unknown>;
  return (Object.keys(mine) as (keyof TaskDraft)[]).filter(
    (key) => key in theirs && JSON.stringify(mine[key]) !== JSON.stringify(theirs[key]),
  );
};

/** Fields not edited here follow the live card, so a teammate's change shows up as it happens. */
export const followLive = (draft: TaskDraft, before: TaskDraft, live: TaskDraft): TaskDraft => {
  const next = { ...draft };
  for (const key of Object.keys(live) as (keyof TaskDraft)[])
    if (JSON.stringify(draft[key]) === JSON.stringify(before[key]))
      Object.assign(next, { [key]: live[key] });
  return next;
};
