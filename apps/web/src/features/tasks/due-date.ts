import type { Task } from './types';

// Due dates are calendar days. They are stored at noon UTC and always read back in UTC,
// so everyone on the board sees the same day regardless of their timezone.
export const toDateInput = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');

export const fromDateInput = (value: string): string | null =>
  value ? `${value}T12:00:00.000Z` : null;

export const formatDueDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });

export const localToday = (): string => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const isOverdue = (task: Pick<Task, 'dueDate' | 'status'>, today = localToday()): boolean =>
  Boolean(task.dueDate) && task.status !== 'done' && toDateInput(task.dueDate) < today;

export const isDueToday = (task: Pick<Task, 'dueDate'>, today = localToday()): boolean =>
  toDateInput(task.dueDate) === today;
