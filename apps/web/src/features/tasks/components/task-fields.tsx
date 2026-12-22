'use client';

import { Input } from '@/components/ui/input';
import { useMembers } from '@/features/workspaces/api/workspace-hooks';
import type { TaskDraft } from '../task-draft';
import type { TaskPriority } from '../types';

interface TaskFieldsProps {
  draft: TaskDraft;
  onChange: (draft: TaskDraft) => void;
  workspaceId: string | undefined;
}

export function TaskFields({ draft, onChange, workspaceId }: TaskFieldsProps) {
  const members = useMembers(workspaceId);
  const activeMembers = (members.data ?? []).filter((member) => member.status === 'active');
  const set = (patch: Partial<TaskDraft>) => onChange({ ...draft, ...patch });

  const toggleAssignee = (userId: string, assigned: boolean) =>
    set({
      assigneeIds: assigned
        ? [...draft.assigneeIds, userId]
        : draft.assigneeIds.filter((id) => id !== userId),
    });

  return (
    <div className="space-y-4">
      <Input
        label="Title"
        value={draft.title}
        maxLength={180}
        onChange={(event) => set({ title: event.target.value })}
      />
      <label className="block space-y-2">
        <span className="text-sm font-medium text-[var(--app-text)]">Description</span>
        <textarea
          value={draft.description}
          maxLength={5000}
          onChange={(event) => set({ description: event.target.value })}
          className="min-h-28 w-full resize-none rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-soft)] px-3 py-3 text-sm text-[var(--app-text)] outline-none transition placeholder:text-[var(--app-subtle)] focus:border-[var(--app-accent)] focus:ring-2 focus:ring-[var(--app-glow)]"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-sm font-medium text-[var(--app-text)]">Priority</span>
          <select
            value={draft.priority}
            onChange={(event) => set({ priority: event.target.value as TaskPriority })}
            className="h-11 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-soft)] px-3 text-sm text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </label>
        <Input
          label="Due date"
          type="date"
          value={draft.dueDate}
          onChange={(event) => set({ dueDate: event.target.value })}
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-[var(--app-text)]">Assignees</legend>
        <div className="app-scrollbar max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-soft)] p-2">
          {activeMembers.map((member) => (
            <label
              key={member.userId}
              className="flex min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm text-[var(--app-text)] hover:bg-[var(--app-bg)]/65"
            >
              <input
                type="checkbox"
                checked={draft.assigneeIds.includes(member.userId)}
                onChange={(event) => toggleAssignee(member.userId, event.target.checked)}
                className="size-4 accent-[var(--app-accent)]"
              />
              <span className="truncate">{member.user?.name ?? 'Unknown member'}</span>
            </label>
          ))}
          {activeMembers.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-[var(--app-subtle)]">
              {members.isLoading ? 'Loading members…' : 'No members to assign.'}
            </p>
          ) : null}
        </div>
      </fieldset>
      <Input
        label="Labels"
        placeholder="frontend, launch"
        value={draft.labels}
        onChange={(event) => set({ labels: event.target.value })}
      />
    </div>
  );
}
