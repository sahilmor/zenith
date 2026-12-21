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

export const toTaskInput = (draft: TaskDraft) =>
  ({
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    priority: draft.priority,
    assigneeIds: draft.assigneeIds,
    dueDate: fromDateInput(draft.dueDate),
    labels: [
      ...new Set(
        draft.labels
          .split(',')
          .map((label) => label.trim())
          .filter(Boolean),
      ),
    ],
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
