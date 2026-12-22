import { describe, expect, it } from 'vitest';
import { isOverdue } from './due-date';
import { changedTaskInput, clashingFields, followLive, toTaskDraft } from './task-draft';
import type { Task } from './types';

const task = {
  id: 'task-1',
  title: 'Ship it',
  description: null,
  priority: 'medium',
  status: 'open',
  assigneeIds: ['user-1'],
  dueDate: '2026-03-10T12:00:00.000Z',
  labels: ['launch'],
} as unknown as Task;

describe('task draft', () => {
  it('sends nothing when the form is untouched', () => {
    expect(changedTaskInput(task, toTaskDraft(task))).toEqual({});
  });

  it('sends only the fields that changed', () => {
    const draft = {
      ...toTaskDraft(task),
      dueDate: '',
      assigneeIds: ['user-1', 'user-2'],
      labels: 'launch, web, web',
    };
    expect(changedTaskInput(task, draft)).toEqual({
      dueDate: null,
      assigneeIds: ['user-1', 'user-2'],
      labels: ['launch', 'web'],
    });
  });

  it('is overdue the day after the due date, not on it', () => {
    expect(isOverdue(task, '2026-03-10')).toBe(false);
    expect(isOverdue(task, '2026-03-11')).toBe(true);
    expect(isOverdue({ ...task, status: 'done' }, '2026-03-11')).toBe(false);
  });

  it('flags only fields both people changed to different values', () => {
    const live = { ...task, title: 'Ship it today', priority: 'high' } as Task;
    const draft = {
      ...toTaskDraft(task),
      title: 'Ship it now',
      priority: 'high' as const,
      labels: 'web',
    };
    // Same new priority is no clash, and labels only changed here.
    expect(clashingFields(task, live, draft)).toEqual(['title']);
    expect(clashingFields(task, task, draft)).toEqual([]);
  });

  it('lets untouched fields follow the live card and keeps edited ones', () => {
    const before = toTaskDraft(task);
    const draft = { ...before, title: 'Mine' };
    const live = { ...before, title: 'Theirs', priority: 'urgent' as const };
    expect(followLive(draft, before, live)).toEqual({
      ...before,
      title: 'Mine',
      priority: 'urgent',
    });
  });
});
