'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCreateColumn } from '../api/board-hooks';

interface CreateColumnDialogProps {
  open: boolean;
  boardId: string | null;
  onClose: () => void;
}

export function CreateColumnDialog({ open, boardId, onClose }: CreateColumnDialogProps) {
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const createColumn = useCreateColumn(boardId);

  const submit = () => {
    createColumn.mutate(
      { name: name.trim(), limit: limit.trim() ? Number(limit) : null },
      {
        onSuccess: () => {
          setName('');
          setLimit('');
          onClose();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      title="New column"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!boardId || name.trim().length < 2}
            loading={createColumn.isPending}
            onClick={submit}
          >
            Create column
          </Button>
        </>
      }
    >
      <Input
        label="Name"
        value={name}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
      />
      <Input
        label="Card limit"
        type="number"
        min={1}
        hint="Optional. The count turns red when a column holds more."
        value={limit}
        onChange={(event) => setLimit(event.target.value)}
      />
    </Dialog>
  );
}
