'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useCreateTask } from '../api/task-hooks';
import { emptyTaskDraft, toTaskInput, type TaskDraft } from '../task-draft';
import { TaskFields } from './task-fields';

interface CreateTaskDialogProps {
  open: boolean;
  columnId: string | null;
  workspaceId: string | undefined;
  onClose: () => void;
}

export function CreateTaskDialog({ open, columnId, workspaceId, onClose }: CreateTaskDialogProps) {
  const [draft, setDraft] = useState<TaskDraft>(emptyTaskDraft);
  const createTask = useCreateTask(columnId);

  const submit = () => {
    createTask.mutate(toTaskInput(draft), {
      onSuccess: () => {
        setDraft(emptyTaskDraft);
        onClose();
      },
    });
  };

  return (
    <Dialog open={open} title="Create task" onClose={onClose}>
      <div className="space-y-4">
        <TaskFields draft={draft} onChange={setDraft} workspaceId={workspaceId} />
        <Button
          type="button"
          className="w-full"
          disabled={!columnId || draft.title.trim().length < 2}
          loading={createTask.isPending}
          onClick={submit}
        >
          <Plus className="size-4" />
          Create task
        </Button>
      </div>
    </Dialog>
  );
}
