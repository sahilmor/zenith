'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { useCreateProject } from '../api/project-hooks';

export const suggestProjectKey = (name: string): string =>
  name
    .replace(/^[^a-z]+|[^a-z0-9]/gi, '')
    .slice(0, 4)
    .toUpperCase();

interface CreateProjectDialogProps {
  open: boolean;
  workspaceId: string | null;
  onClose: () => void;
}

export function CreateProjectDialog({ open, workspaceId, onClose }: CreateProjectDialogProps) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const createProject = useCreateProject(workspaceId);
  const router = useRouter();
  // Suggested from the name until someone types their own.
  const projectKey = key || suggestProjectKey(name);

  const submit = () => {
    createProject.mutate(
      {
        name: name.trim(),
        key: projectKey,
        description: description.trim() ? description : null,
        visibility: 'private',
      },
      {
        onSuccess: (project) => {
          setName('');
          setKey('');
          setDescription('');
          onClose();
          router.push(`/dashboard/projects/${project.id}`);
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      title="New project"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!workspaceId || name.trim().length < 2 || projectKey.trim().length < 2}
            loading={createProject.isPending}
            onClick={submit}
          >
            Create project
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-4">
        <Input
          label="Name"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          label="Short key"
          value={projectKey}
          maxLength={10}
          placeholder="WEB"
          onChange={(event) => setKey(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
      </div>
      <Textarea
        label="Description"
        hint="Optional. Shown under the board's name."
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <p className="border-t border-ink pt-3 text-sm leading-normal">
        The board starts with four columns. Rename them or add more any time.
      </p>
    </Dialog>
  );
}
