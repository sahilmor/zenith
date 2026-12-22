'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useCreateWorkspace } from '../api/workspace-hooks';

interface CreateWorkspaceDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateWorkspaceDialog({ open, onClose }: CreateWorkspaceDialogProps) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  const createWorkspace = useCreateWorkspace();

  const submit = () => {
    createWorkspace.mutate(
      {
        name,
        description: description.trim() ? description : null,
        visibility: 'private',
      },
      {
        onSuccess: (workspace) => {
          setCurrentWorkspaceId(workspace.id);
          setName('');
          setDescription('');
          onClose();
          router.push('/dashboard');
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      title="New workspace"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={name.trim().length < 2}
            loading={createWorkspace.isPending}
            onClick={submit}
          >
            Create workspace
          </Button>
        </>
      }
    >
      <Input
        label="Name"
        hint="Usually your team or company name."
        value={name}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
      />
      <Textarea
        label="Description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
    </Dialog>
  );
}
