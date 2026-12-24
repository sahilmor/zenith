import { isOverdue, toDateInput } from './due-date';
import type { Task, TaskPriority } from './types';

export interface BoardFilter {
  mine: boolean;
  due: '' | 'overdue' | 'week';
  assigneeId: string;
  label: string;
  priority: TaskPriority | '';
}

export const noFilter: BoardFilter = {
  mine: false,
  due: '',
  assigneeId: '',
  label: '',
  priority: '',
};

export const isFiltering = (filter: BoardFilter): boolean =>
  Object.values(filter).some((value) => value !== false && value !== '');

const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Cards matching every chosen filter. `today` is the viewer's own calendar day, YYYY-MM-DD. */
export const filterTasks = (
  tasks: Task[],
  filter: BoardFilter,
  me: string | undefined,
  today: string,
  doneColumnIds: ReadonlySet<string> = new Set(),
): Task[] =>
  tasks.filter((task) => {
    const due = toDateInput(task.dueDate);
    return (
      (!filter.mine || (Boolean(me) && task.assigneeIds.includes(me ?? ''))) &&
      (filter.due !== 'overdue' || (isOverdue(task, today) && !doneColumnIds.has(task.columnId))) &&
      (filter.due !== 'week' || (due >= today && due <= addDays(today, 6))) &&
      (!filter.assigneeId || task.assigneeIds.includes(filter.assigneeId)) &&
      (!filter.label || task.labels.includes(filter.label)) &&
      (!filter.priority || task.priority === filter.priority)
    );
  });
