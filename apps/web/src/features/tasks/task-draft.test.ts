import { describe, expect, it } from 'vitest';
import { isOverdue } from './due-date';
import { changedTaskInput, toTaskDraft } from './task-draft';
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
});
