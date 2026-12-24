import { describe, expect, it } from 'vitest';
import { filterTasks, isFiltering, noFilter } from './board-filter';
import type { Task } from './types';

const card = (id: string, fields: Partial<Task>): Task =>
  ({
    id,
    status: 'open',
    priority: 'medium',
    assigneeIds: [],
    labels: [],
    dueDate: null,
    ...fields,
  }) as Task;

const tasks = [
  card('late', { dueDate: '2026-03-08T12:00:00.000Z', assigneeIds: ['me'], labels: ['web'] }),
  card('today', { dueDate: '2026-03-10T12:00:00.000Z', priority: 'urgent' }),
  card('in-six', { dueDate: '2026-03-16T12:00:00.000Z', assigneeIds: ['ada'] }),
  card('in-seven', { dueDate: '2026-03-17T12:00:00.000Z', labels: ['web'] }),
  card('late-but-done', { dueDate: '2026-03-01T12:00:00.000Z', columnId: 'shipped' }),
];
const ids = (filter: Partial<typeof noFilter>) =>
  filterTasks(tasks, { ...noFilter, ...filter }, 'me', '2026-03-10', new Set(['shipped'])).map(
    (task) => task.id,
  );

describe('board filter', () => {
  it('shows everything with no filter', () => {
    expect(isFiltering(noFilter)).toBe(false);
    expect(ids({})).toHaveLength(5);
  });

  it('filters by each rule and combines them', () => {
    expect(isFiltering({ ...noFilter, mine: true })).toBe(true);
    expect(ids({ mine: true })).toEqual(['late']);
    expect(ids({ due: 'overdue' })).toEqual(['late']);
    expect(ids({ due: 'week' })).toEqual(['today', 'in-six']);
    expect(ids({ assigneeId: 'ada' })).toEqual(['in-six']);
    expect(ids({ priority: 'urgent' })).toEqual(['today']);
    expect(ids({ label: 'web' })).toEqual(['late', 'in-seven']);
    expect(ids({ label: 'web', mine: true })).toEqual(['late']);
  });
});
