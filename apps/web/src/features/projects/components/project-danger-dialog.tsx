'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Project } from '../types';

type ProjectDangerAction = 'archive' | 'restore' | 'delete';

interface ProjectDangerDialogProps {
  action: ProjectDangerAction | null;
  project: Project | null;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

const copy = {
  archive: {
    title: (name: string) => `Archive ${name}?`,
    body: 'The board stays visible, but nobody can change it until you restore it.',
    button: 'Archive project',
    variant: 'danger-outline' as const,
  },
  restore: {
    title: (name: string) => `Restore ${name}?`,
    body: 'The board becomes editable again for everyone in the workspace.',
    button: 'Restore project',
    variant: 'primary' as const,
  },
  delete: {
    title: (name: string) => `Delete ${name}?`,
    body: 'This deletes the board, all its cards and their comments, for everyone. It cannot be undone.',
    button: 'Delete project',
    variant: 'danger' as const,
  },
};

export function ProjectDangerDialog({
  action,
  project,
  loading,
  onClose,
  onConfirm,
}: ProjectDangerDialogProps) {
  const [typed, setTyped] = useState('');
  const text = action ? copy[action] : null;
  const name = project?.name ?? 'this project';
  // Deleting asks for the name, so it is never one stray click.
  const blocked = action === 'delete' && typed.trim() !== project?.name;
  const close = () => {
    setTyped('');
    onClose();
  };
  return (
    <Dialog
      open={Boolean(action && project)}
      title={text?.title(name) ?? 'Project'}
      onClose={close}
      footer={
        text ? (
          <>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              variant={text.variant}
              loading={Boolean(loading)}
              disabled={blocked}
              onClick={onConfirm}
            >
              {text.button}
            </Button>
          </>
        ) : null
      }
    >
      <p className="text-base leading-normal">{text?.body}</p>
      {action === 'delete' ? (
        <Input
          label="Type the project name to confirm"
          placeholder={project?.name}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      ) : null}
    </Dialog>
  );
}
