'use client';

import { useState } from 'react';
import { Kbd } from '@/components/layout/command-menu';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { controlClass } from '@/components/ui/input';
import type { BoardColumn } from '@/features/boards/types';
import { cn } from '@/lib/utils';
import { useCreateTask } from '../api/task-hooks';
import { emptyTaskDraft, toTaskInput, type TaskDraft } from '../task-draft';
import { FieldRow, TaskFields } from './task-fields';

interface CreateTaskDialogProps {
  open: boolean;
  columnId: string | null;
  columns: BoardColumn[];
  workspaceId: string | undefined;
  onClose: () => void;
}

export function CreateTaskDialog(props: CreateTaskDialogProps) {
  // Remounted on each open, so it starts in the column it was opened from.
  return props.open ? <CreateTask key={props.columnId} {...props} /> : null;
}

function CreateTask({ columnId, columns, workspaceId, onClose }: CreateTaskDialogProps) {
  const [draft, setDraft] = useState<TaskDraft>(emptyTaskDraft);
  const [column, setColumn] = useState(columnId);
  const createTask = useCreateTask(column);
  const ready = Boolean(column) && draft.title.trim().length >= 2;

  const submit = () => {
    if (ready) createTask.mutate(toTaskInput(draft), { onSuccess: onClose });
  };

  return (
    <Dialog
      open
      title="New task"
      onClose={onClose}
      className="max-w-[600px]"
      footer={
        <>
          <span className="mr-auto hidden text-xs text-muted sm:inline">
            <Kbd>Ctrl Enter</Kbd> to create
          </span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!ready} loading={createTask.isPending} onClick={submit}>
            Create task
          </Button>
        </>
      }
    >
      <div
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submit();
        }}
      >
        <TaskFields
          draft={draft}
          onChange={setDraft}
          workspaceId={workspaceId}
          first={
            <FieldRow label="Column">
              <select
                aria-label="Column"
                value={column ?? ''}
                onChange={(event) => setColumn(event.target.value)}
                className={cn(controlClass, 'w-auto py-1.5 text-sm font-semibold')}
              >
                {columns.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </FieldRow>
          }
        />
      </div>
    </Dialog>
  );
}
