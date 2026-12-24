'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Avatar } from '@/components/ui/avatar';
import type { BoardColumn } from '@/features/boards/types';
import { DotsSixVerticalIcon } from '@/components/ui/icons';
import { LabelTag } from '@/components/ui/tag';
import { usePresence } from '@/features/realtime/hooks';
import { useMembers } from '@/features/workspaces/api/workspace-hooks';
import { useAuthStore } from '@/stores/auth-store';
import { cn } from '@/lib/utils';
import { formatDueDate, isDueToday, isOverdue } from '../due-date';
import type { Task } from '../types';
import { PriorityMark } from './priority-mark';

/** WEB-14, or null for a card that has no number yet. */
export const cardKey = (projectKey: string | undefined, number: number | null) =>
  projectKey && number ? `${projectKey}-${number}` : null;

interface TaskCardProps {
  task: Task;
  projectKey?: string | undefined;
  /** Shown on phones, where dragging is clumsy: a Move to picker. */
  moveTo?: { columns: BoardColumn[]; onMove: (task: Task, columnId: string) => void } | undefined;
  disabled?: boolean;
  done?: boolean;
  selected?: boolean;
  onOpen: (task: Task) => void;
}

export function TaskCard({
  task,
  projectKey,
  moveTo,
  disabled = false,
  done = false,
  selected,
  onOpen,
}: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled,
  });
  const members = useMembers(task.workspaceId);
  const assignees = (members.data ?? []).filter((member) =>
    task.assigneeIds.includes(member.userId),
  );
  const me = useAuthStore((state) => state.user?.id);
  const viewers = (usePresence('task', task.id)?.users ?? []).filter((user) => user.userId !== me);
  const late = !done && isOverdue(task);
  const today = !done && !late && isDueToday(task);

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'border border-ink bg-surface p-3',
        selected && 'outline outline-[3px] -outline-offset-1 outline-accent',
        isDragging && 'opacity-40',
      )}
    >
      <div className="flex min-h-5 items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1">
          {cardKey(projectKey, task.number) ? (
            <span className="mr-1 text-xs font-semibold text-muted">
              {cardKey(projectKey, task.number)}
            </span>
          ) : null}
          {task.labels.slice(0, 2).map((label) => (
            <LabelTag key={label} name={label} />
          ))}
        </span>
        <span className="flex items-center gap-1.5">
          {viewers.length > 0 ? (
            <span
              className="flex -space-x-1"
              role="img"
              aria-label={`Open now by ${viewers.map((user) => user.name).join(', ')}`}
            >
              {viewers.slice(0, 3).map((user) => (
                <Avatar
                  key={user.userId}
                  name={user.name}
                  src={user.avatar}
                  className="size-5 text-[9px] ring-2 ring-accent"
                />
              ))}
            </span>
          ) : null}
          {disabled ? null : (
            <button
              type="button"
              className="-mr-1 cursor-grab touch-none p-0.5 text-muted hover:text-ink"
              aria-label={`Drag ${task.title}`}
              {...attributes}
              {...listeners}
            >
              <DotsSixVerticalIcon weight="bold" className="size-4" />
            </button>
          )}
        </span>
      </div>
      <button
        type="button"
        className={cn(
          'mb-3.5 mt-2 block w-full cursor-pointer break-words text-left text-base font-semibold leading-tight tracking-[-0.01em] hover:underline',
          done && 'text-muted',
        )}
        onClick={() => onOpen(task)}
      >
        {task.title}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-medium">
        {assignees.length > 0 ? (
          <span className="flex gap-0.5">
            {assignees.slice(0, 4).map((member) => (
              <Avatar
                key={member.userId}
                name={member.user?.name}
                src={member.user?.avatar}
                className="size-6 text-[10px]"
              />
            ))}
          </span>
        ) : (
          <span className="text-muted">Unassigned</span>
        )}
        <span className="flex items-center gap-2">
          <span
            className="flex items-center gap-1 font-extrabold"
            title={`${task.priority[0]?.toUpperCase()}${task.priority.slice(1)} priority`}
          >
            <PriorityMark priority={task.priority} />
            {task.priority === 'urgent' ? (
              <span className="text-danger">Urgent</span>
            ) : task.priority === 'high' ? (
              'High'
            ) : (
              <span className="sr-only">{task.priority} priority</span>
            )}
          </span>
          {task.dueDate ? (
            <span
              className={cn(
                (today || late) && 'px-1.5 py-px font-extrabold',
                today && 'bg-soon text-[#0a0a0a]',
                late && 'bg-danger text-bg',
              )}
            >
              {late ? 'Late, ' : ''}
              {today ? 'Today' : formatDueDate(task.dueDate)}
            </span>
          ) : null}
        </span>
      </div>
      {moveTo ? (
        <select
          aria-label={`Move ${task.title} to`}
          value=""
          onChange={(event) => moveTo.onMove(task, event.target.value)}
          className="-mb-2 mt-3 w-full cursor-pointer border-t border-soft bg-surface py-2 text-sm font-semibold md:hidden"
        >
          <option value="" disabled>
            Move to
          </option>
          {moveTo.columns
            .filter((column) => column.id !== task.columnId)
            .map((column) => (
              <option key={column.id} value={column.id}>
                {column.name}
              </option>
            ))}
        </select>
      ) : null}
    </article>
  );
}
