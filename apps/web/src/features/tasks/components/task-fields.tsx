'use client';

import type { ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { controlClass } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { LabelTag } from '@/components/ui/tag';
import { useProject, useProjectPeople } from '@/features/projects/api/project-hooks';
import { useMembers } from '@/features/workspaces/api/workspace-hooks';
import { cn } from '@/lib/utils';
import { splitLabels, type TaskDraft } from '../task-draft';
import type { TaskPriority } from '../types';

interface TaskFieldsProps {
  draft: TaskDraft;
  onChange: (draft: TaskDraft) => void;
  projectId: string;
  /** The open card shows its title big, like a heading. */
  bigTitle?: boolean;
  /** A first row, such as the column the card is in. */
  first?: ReactNode;
  disabled?: boolean;
}

const priorities = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium', on: 'bg-accent text-accent-ink' },
  { value: 'high', label: 'High', on: 'bg-soon text-[#0a0a0a]' },
  { value: 'urgent', label: 'Urgent', on: 'bg-danger text-bg' },
] as const satisfies readonly { value: TaskPriority; label: string; on?: string }[];

export function FieldRow({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="contents">
      <dt className="border-b border-soft py-2.5 text-xs font-medium text-muted">{label}</dt>
      <dd className="min-w-0 border-b border-soft py-2">{children}</dd>
    </div>
  );
}

export function TaskFields({
  draft,
  onChange,
  projectId,
  bigTitle,
  first,
  disabled,
}: TaskFieldsProps) {
  const people = useProjectPeople(projectId);
  const members = useMembers(useProject(projectId).data?.workspaceId);
  // Someone who can't see the project any more can still be taken off the card.
  const choices = (members.data ?? []).filter(
    (member) => people.includes(member) || draft.assigneeIds.includes(member.userId),
  );
  const set = (patch: Partial<TaskDraft>) => onChange({ ...draft, ...patch });
  const toggle = (userId: string) =>
    set({
      assigneeIds: draft.assigneeIds.includes(userId)
        ? draft.assigneeIds.filter((id) => id !== userId)
        : [...draft.assigneeIds, userId],
    });
  const small = cn(controlClass, 'py-1.5 text-sm');

  return (
    <div className="flex flex-col gap-5">
      {bigTitle ? (
        <textarea
          aria-label="Title"
          value={draft.title}
          maxLength={180}
          rows={2}
          disabled={disabled}
          onChange={(event) => set({ title: event.target.value })}
          className="w-full resize-none bg-transparent text-[30px] font-extrabold leading-none tracking-[-0.04em] outline-none focus:bg-bg disabled:text-ink"
        />
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">Title</span>
          <input
            autoFocus
            value={draft.title}
            maxLength={180}
            placeholder="What needs doing?"
            onChange={(event) => set({ title: event.target.value })}
            className={cn(controlClass, 'text-lg font-semibold')}
          />
        </label>
      )}
      <dl className="grid grid-cols-[100px_minmax(0,1fr)] border-t border-ink">
        {first}
        <FieldRow label="Assignees">
          <div role="group" aria-label="Assignees" className="flex flex-wrap gap-1.5">
            {choices.map((member) => {
              const on = draft.assigneeIds.includes(member.userId);
              return (
                <button
                  key={member.userId}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggle(member.userId)}
                  className={cn(
                    'flex cursor-pointer items-center gap-1.5 border py-0.5 pl-0.5 pr-2 text-sm disabled:cursor-default',
                    on
                      ? 'border-ink font-semibold'
                      : 'border-transparent text-muted hover:border-soft',
                  )}
                >
                  <Avatar
                    name={member.user?.name}
                    src={member.user?.avatar}
                    className="size-5 text-[9px]"
                  />
                  {member.user?.name.split(' ')[0] ?? 'Member'}
                </button>
              );
            })}
            {choices.length === 0 ? (
              <span className="text-sm text-muted">
                {members.isLoading ? 'Loading people' : 'No one to assign yet.'}
              </span>
            ) : null}
          </div>
        </FieldRow>
        <FieldRow label="Priority">
          <Segmented
            label="Priority"
            options={priorities}
            value={draft.priority}
            disabled={disabled}
            onChange={(priority) => set({ priority })}
          />
        </FieldRow>
        <FieldRow label="Due">
          <input
            type="date"
            aria-label="Due date"
            value={draft.dueDate}
            disabled={disabled}
            onChange={(event) => set({ dueDate: event.target.value })}
            className={cn(small, 'w-auto')}
          />
        </FieldRow>
        <FieldRow label="Labels">
          <input
            aria-label="Labels"
            placeholder="Design, Launch"
            value={draft.labels}
            disabled={disabled}
            onChange={(event) => set({ labels: event.target.value })}
            className={small}
          />
          {draft.labels.trim() ? (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {splitLabels(draft.labels).map((label) => (
                <LabelTag key={label} name={label} />
              ))}
            </span>
          ) : null}
        </FieldRow>
      </dl>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold">Description</span>
        <textarea
          value={draft.description}
          maxLength={5000}
          rows={4}
          disabled={disabled}
          placeholder="Add the details someone needs to do this."
          onChange={(event) => set({ description: event.target.value })}
          className={cn(controlClass, 'resize-y leading-normal')}
        />
      </label>
    </div>
  );
}
