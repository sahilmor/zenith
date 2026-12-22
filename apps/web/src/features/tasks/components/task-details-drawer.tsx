'use client';

import { Archive, Check, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { TaskFields } from './task-fields';

interface TaskDetailsDrawerProps {
  task: Task | null;
  canEdit: boolean;
  onClose: () => void;
}

export function TaskDetailsDrawer({ task, canEdit, onClose }: TaskDetailsDrawerProps) {
  // Keyed by task, so live updates to the open task never reset what is being typed.
  return task ? <TaskDrawer key={task.id} task={task} canEdit={canEdit} onClose={onClose} /> : null;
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

const sectionClass = 'rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-soft)] p-4';

function TaskDrawer({
  task,
  canEdit,
  onClose,
}: Readonly<{ task: Task; canEdit: boolean; onClose: () => void }>) {
  const [opened] = useState(task);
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
      aria-labelledby="task-details-title"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl min-w-0 flex-col border-l border-[var(--app-border)] bg-[var(--app-panel)] text-[var(--app-text)] shadow-2xl shadow-black/30 outline-none"
    >
      <header className="flex min-w-0 items-center justify-between gap-3 border-b border-[var(--app-border)] px-5 py-4">
        <h2 id="task-details-title" className="text-lg font-semibold">
          Task details
        </h2>
        <Button type="button" variant="ghost" size="icon" onClick={close} aria-label="Close task">
          <X className="size-4" />
        </Button>
      </header>
      <div className="app-scrollbar flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <fieldset disabled={!editable}>
          <TaskFields draft={draft} onChange={setDraft} workspaceId={task.workspaceId} />
        </fieldset>
        <fieldset disabled={!editable} className={sectionClass}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Subtasks</h3>
            <span className="text-xs text-[var(--app-subtle)]">
              {(subtasks.data ?? []).filter((subtask) => subtask.completed).length} of{' '}
              {subtasks.data?.length ?? 0} done
            </span>
          </div>
          <form
            className="mt-4 flex min-w-0 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (subtaskTitle.trim().length < 2) return;
              createSubtask.mutate(
                { title: subtaskTitle.trim() },
                { onSuccess: () => setSubtaskTitle('') },
              );
            }}
          >
            <Input
              aria-label="Subtask title"
              placeholder="Add a subtask"
              value={subtaskTitle}
              maxLength={180}
              onChange={(event) => setSubtaskTitle(event.target.value)}
            />
            <Button
              type="submit"
              size="icon"
              disabled={subtaskTitle.trim().length < 2}
              loading={createSubtask.isPending}
              aria-label="Create subtask"
            >
              <Plus className="size-4" />
            </Button>
          </form>
          <div className="mt-4 space-y-2">
            {(subtasks.data ?? []).map((subtask) => (
              <div
                key={subtask.id}
                className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/65 px-3 py-2"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={subtask.completed}
                  aria-label={`${subtask.title} done`}
                  className="grid size-5 shrink-0 place-items-center rounded border border-[var(--app-border)] hover:border-[var(--app-accent)]"
                  onClick={() =>
                    updateSubtask.mutate({
                      subtaskId: subtask.id,
                      input: { completed: !subtask.completed },
                    })
                  }
                >
                  {subtask.completed ? <Check className="size-3.5 text-emerald-300" /> : null}
                </button>
                <span
                  className={`min-w-0 flex-1 break-words text-sm ${
                    subtask.completed ? 'text-[var(--app-subtle)] line-through' : ''
                  }`}
                >
                  {subtask.title}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => deleteSubtask.mutate(subtask.id)}
                  aria-label={`Delete subtask ${subtask.title}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </fieldset>
        <TaskComments task={task} canEdit={editable} />
        <section className={sectionClass}>
          <h3 className="text-sm font-semibold">History</h3>
          <ul className="mt-3 space-y-2 text-sm text-[var(--app-muted)]">
            {(activity.data ?? []).map((item) => (
              <li key={item.id}>
                <span className="font-medium text-[var(--app-text)]">
                  {members.data?.find((member) => member.userId === item.userId)?.user?.name ??
                    'Former member'}
                </span>{' '}
                {activityText[item.action] ?? item.action.replace('.', ' ')}
                <span className="ml-2 text-xs text-[var(--app-subtle)]">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {editable ? (
        <footer className="flex flex-wrap justify-between gap-3 border-t border-[var(--app-border)] px-5 py-4">
          <Button
            type="button"
            variant="destructive"
            onClick={archive}
            loading={deleteTask.isPending}
          >
            <Archive className="size-4" />
            Archive
          </Button>
          <Button
            type="button"
            onClick={save}
            loading={updateTask.isPending}
            disabled={draft.title.trim().length < 2}
          >
            Save
          </Button>
        </footer>
      ) : task.archived ? (
        <footer className="flex items-center justify-between gap-3 border-t border-[var(--app-border)] px-5 py-4 text-sm text-[var(--app-muted)]">
          This task is archived.
          {canEdit ? (
            <Button
              type="button"
              variant="secondary"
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
