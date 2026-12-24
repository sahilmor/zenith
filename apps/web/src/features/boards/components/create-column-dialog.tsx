'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckList } from '@/components/ui/check-list';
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
  const [done, setDone] = useState<string[]>([]);
  const createColumn = useCreateColumn(boardId);

  const submit = () => {
    createColumn.mutate(
      {
        name: name.trim(),
        limit: limit.trim() ? Number(limit) : null,
        // Left out, the name decides: a column called Done is one either way.
        ...(done.length > 0 ? { done: true } : {}),
      },
      {
        onSuccess: () => {
          setName('');
          setLimit('');
          setDone([]);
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
      <CheckList
        label="When a card gets here"
        options={[{ value: 'done', label: 'It is done' }]}
        value={done}
        onChange={setDone}
        hint="Done cards are never late, and leave everyone's list of open cards."
      />
    </Dialog>
  );
}
