'use client';

import { controlClass } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { WorkspaceMember } from '@/features/workspaces/types';
import { isFiltering, noFilter, type BoardFilter } from '../board-filter';
import type { TaskPriority } from '../types';

interface BoardFiltersProps {
  filter: BoardFilter;
  onChange: (filter: BoardFilter) => void;
  members: WorkspaceMember[];
  labels: string[];
  shown: number;
  total: number;
}

const priorities: TaskPriority[] = ['urgent', 'high', 'medium', 'low'];

const chipClass = (on: boolean) =>
  cn(
    'h-9 shrink-0 cursor-pointer border-2 border-ink px-3 text-sm font-semibold',
    on ? 'bg-ink text-bg' : 'bg-surface',
  );

const pickClass = (on: boolean) =>
  cn(controlClass, 'h-9 w-auto shrink-0 py-0 text-sm font-semibold', on && 'border-ink');

export function BoardFilters({
  filter,
  onChange,
  members,
  labels,
  shown,
  total,
}: BoardFiltersProps) {
  const set = (patch: Partial<BoardFilter>) => onChange({ ...filter, ...patch });
  const due = (value: BoardFilter['due']) => set({ due: filter.due === value ? '' : value });

  return (
    <>
      {/* One row that scrolls sideways on phones, wrapping on wider screens. */}
      <div
        role="group"
        aria-label="Filter cards"
        className="app-scrollbar flex items-center gap-2 overflow-x-auto px-4 pt-4 md:flex-wrap md:px-7"
      >
        <button
          type="button"
          aria-pressed={filter.mine}
          className={chipClass(filter.mine)}
          onClick={() => set({ mine: !filter.mine })}
        >
          Mine
        </button>
        <button
          type="button"
          aria-pressed={filter.due === 'overdue'}
          className={chipClass(filter.due === 'overdue')}
          onClick={() => due('overdue')}
        >
          Overdue
        </button>
        <button
          type="button"
          aria-pressed={filter.due === 'week'}
          className={chipClass(filter.due === 'week')}
          onClick={() => due('week')}
        >
          Due in 7 days
        </button>
        <select
          aria-label="Person"
          value={filter.assigneeId}
          onChange={(event) => set({ assigneeId: event.target.value })}
          className={pickClass(Boolean(filter.assigneeId))}
        >
          <option value="">Anyone</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.user?.name ?? 'Member'}
            </option>
          ))}
        </select>
        {labels.length > 0 ? (
          <select
            aria-label="Label"
            value={filter.label}
            onChange={(event) => set({ label: event.target.value })}
            className={pickClass(Boolean(filter.label))}
          >
            <option value="">Any label</option>
            {labels.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        ) : null}
        <select
          aria-label="Priority"
          value={filter.priority}
          onChange={(event) => set({ priority: event.target.value as BoardFilter['priority'] })}
          className={pickClass(Boolean(filter.priority))}
        >
          <option value="">Any priority</option>
          {priorities.map((priority) => (
            <option key={priority} value={priority}>
              {priority[0]?.toUpperCase()}
              {priority.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {isFiltering(filter) ? (
        <p role="status" className="px-4 pt-2 text-sm text-muted md:px-7">
          {shown} of {total} cards.{' '}
          <button
            type="button"
            onClick={() => onChange(noFilter)}
            className="cursor-pointer font-semibold text-ink underline"
          >
            Clear
          </button>{' '}
          to drag cards again.
        </p>
      ) : null}
    </>
  );
}
