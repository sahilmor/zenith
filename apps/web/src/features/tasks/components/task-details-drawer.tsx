'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckIcon, TrashIcon, XIcon } from '@/components/ui/icons';
import { controlClass } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import type { BoardColumn } from '@/features/boards/types';
import { cn } from '@/lib/utils';
import { useRealtimeRoom } from '@/features/realtime/hooks';
import { useMembers } from '@/features/workspaces/api/workspace-hooks';
import { useActivity } from '../api/task-collaboration-hooks';
import {
  useCreateSubtask,
  useDeleteSubtask,
  useDeleteTask,
  useRestoreTask,
  useSubtasks,
  useUpdateSubtask,
  useUpdateTask,
} from '../api/task-hooks';
import { changedTaskInput, toTaskDraft } from '../task-draft';
import type { Task } from '../types';
import { TaskComments } from './task-comments';
import { FieldRow, TaskFields } from './task-fields';

interface TaskDetailsDrawerProps {
  task: Task | null;
  canEdit: boolean;
  columns: BoardColumn[];
  projectKey: string | undefined;
  onMove: (task: Task, columnId: string) => void;
  onClose: () => void;
}

export function TaskDetailsDrawer({ task, ...props }: TaskDetailsDrawerProps) {
  // Keyed by task, so live updates to the open task never reset what is being typed.
  return task ? <TaskDrawer key={task.id} task={task} {...props} /> : null;
}

const activityText: Record<string, string> = {
  'task.created': 'created this task',
  'task.updated': 'updated this task',
  'task.moved': 'moved this task',
  'task.archived': 'archived this task',
  'task.restored': 'restored this task',
  'comment.added': 'commented',
  'comment.replied': 'replied to a comment',
  'comment.updated': 'edited a comment',
  'comment.deleted': 'deleted a comment',
};

function TaskDrawer({
  task,
  canEdit,
  columns,
  projectKey,
  onMove,
  onClose,
}: Readonly<Omit<TaskDetailsDrawerProps, 'task'> & { task: Task }>) {
  const [opened] = useState(task);
  const [tab, setTab] = useState<'comments' | 'activity'>('comments');
  const [draft, setDraft] = useState(() => toTaskDraft(task));
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const restoreTask = useRestoreTask();
  const subtasks = useSubtasks(task.id);
  const createSubtask = useCreateSubtask(task.id);
  const updateSubtask = useUpdateSubtask(task.id);
  const deleteSubtask = useDeleteSubtask(task.id);
  const activity = useActivity(task.id);
  const members = useMembers(task.workspaceId);
  useRealtimeRoom('task', task.id);

  const editable = canEdit && !task.archived;
  const column = columns.find((item) => item.id === task.columnId);
  const done = (subtasks.data ?? []).filter((subtask) => subtask.completed).length;
  const total = subtasks.data?.length ?? 0;

  const ref = useRef<HTMLElement>(null);
  const close = () => {
    const unsaved = Object.keys(changedTaskInput(opened, draft)).length > 0;
    if (!unsaved || window.confirm('Discard your unsaved changes to this task?')) onClose();
  };

  // Focus moves into the drawer, and back to the card once it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const save = () => {
    // Send only what was changed here, so a teammate's edit to another field is not overwritten.
    const input = changedTaskInput(opened, draft);
    if (Object.keys(input).length === 0) return onClose();
    updateTask.mutate({ taskId: task.id, input }, { onSuccess: onClose });
  };

  const archive = () => {
    if (window.confirm('Archive this task? It will be removed from the board.'))
      deleteTask.mutate(task, { onSuccess: onClose });
  };

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Card: ${task.title}`}
      className="fixed inset-y-0 right-0 z-40 flex w-full min-w-0 flex-col border-l-[3px] border-ink bg-surface text-ink outline-none md:w-[460px]"
    >
      <header className="flex min-w-0 items-center justify-between gap-3 border-b border-ink px-5 py-3">
        <p className="truncate text-sm font-semibold">
          {projectKey}
          <span className="font-medium text-muted"> in {column?.name ?? 'a column'}</span>
        </p>
        <button
          type="button"
          onClick={close}
          aria-label="Close card"
          className="cursor-pointer p-1"
        >
          <XIcon className="size-5" />
        </button>
      </header>
      <div className="app-scrollbar flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
        <TaskFields
          bigTitle
          draft={draft}
          onChange={setDraft}
          workspaceId={task.workspaceId}
          disabled={!editable}
          first={
            <FieldRow label="Status">
              {editable ? (
                <select
                  aria-label="Status"
                  value={task.columnId}
                  onChange={(event) => onMove(task, event.target.value)}
                  className={cn(controlClass, 'w-auto py-1.5 text-sm font-semibold')}
                >
                  {columns.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm font-semibold">{column?.name}</span>
              )}
            </FieldRow>
          }
        />
        <section aria-label="Subtasks">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold">
            <h3>Subtasks</h3>
            <span>
              {done} of {total}
            </span>
          </div>
          <div className="h-1.5 bg-track">
            <div
              className="h-1.5 bg-accent"
              style={{ width: total ? `${(done / total) * 100}%` : 0 }}
            />
          </div>
          <ul className="mt-2">
            {(subtasks.data ?? []).map((subtask) => (
              <li
                key={subtask.id}
                className="flex min-w-0 items-center gap-2.5 border-b border-soft py-2"
              >
                <button
                  type="button"
                  role="checkbox"
                  disabled={!editable}
                  aria-checked={subtask.completed}
                  aria-label={`${subtask.title} done`}
                  className={cn(
                    'grid size-4 shrink-0 cursor-pointer place-items-center border-2 border-ink',
                    subtask.completed && 'bg-ink text-bg',
                  )}
                  onClick={() =>
                    updateSubtask.mutate({
                      subtaskId: subtask.id,
                      input: { completed: !subtask.completed },
                    })
                  }
                >
                  {subtask.completed ? <CheckIcon weight="bold" className="size-3" /> : null}
                </button>
                <span
                  className={cn(
                    'min-w-0 flex-1 break-words text-[15px]',
                    subtask.completed && 'text-muted line-through',
                  )}
                >
                  {subtask.title}
                </span>
                {editable ? (
                  <button
                    type="button"
                    className="cursor-pointer p-1 text-muted hover:text-ink"
                    onClick={() => deleteSubtask.mutate(subtask.id)}
                    aria-label={`Delete subtask ${subtask.title}`}
                  >
                    <TrashIcon className="size-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {editable ? (
            <form
              className="mt-2 flex min-w-0 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (subtaskTitle.trim().length < 2) return;
                createSubtask.mutate(
                  { title: subtaskTitle.trim() },
                  { onSuccess: () => setSubtaskTitle('') },
                );
              }}
            >
              <input
                aria-label="Subtask title"
                placeholder="Add a subtask"
                value={subtaskTitle}
                maxLength={180}
                onChange={(event) => setSubtaskTitle(event.target.value)}
                className={cn(controlClass, 'py-1.5 text-sm')}
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="h-auto"
                disabled={subtaskTitle.trim().length < 2}
                loading={createSubtask.isPending}
              >
                Add
              </Button>
            </form>
          ) : null}
        </section>
        <section className="flex flex-col gap-3 border-t border-ink pt-3">
          <Segmented
            label="Show"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'comments', label: 'Comments' },
              { value: 'activity', label: 'Activity' },
            ]}
          />
          {tab === 'comments' ? (
            <TaskComments task={task} canEdit={editable} />
          ) : (
            <ul className="text-sm">
              {(activity.data ?? []).map((item) => (
                <li key={item.id} className="border-b border-soft py-2">
                  <span className="font-semibold">
                    {members.data?.find((member) => member.userId === item.userId)?.user?.name ??
                      'Former member'}
                  </span>{' '}
                  {activityText[item.action] ?? item.action.replace('.', ' ')}
                  <span className="block text-xs text-muted">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
              {activity.isSuccess && activity.data.length === 0 ? (
                <li className="text-muted">Nothing yet.</li>
              ) : null}
            </ul>
          )}
        </section>
      </div>
      {editable ? (
        <footer className="flex flex-wrap justify-between gap-3 border-t-2 border-ink px-5 py-3">
          <Button
            type="button"
            variant="danger-outline"
            onClick={archive}
            loading={deleteTask.isPending}
          >
            Archive
          </Button>
          <Button
            type="button"
            onClick={save}
            loading={updateTask.isPending}
            disabled={draft.title.trim().length < 2}
          >
            Save and close
          </Button>
        </footer>
      ) : task.archived ? (
        <footer className="flex items-center justify-between gap-3 border-t-2 border-ink px-5 py-3 text-sm">
          This card is archived.
          {canEdit ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => restoreTask.mutate(task)}
              loading={restoreTask.isPending}
            >
              Restore
            </Button>
          ) : null}
        </footer>
      ) : null}
    </aside>
  );
}
