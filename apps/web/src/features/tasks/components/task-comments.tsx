'use client';

import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useMembers } from '@/features/workspaces/api/workspace-hooks';
import type { WorkspaceMember } from '@/features/workspaces/types';
import { useAuthStore } from '@/stores/auth-store';
import {
  useComments,
  useCreateComment,
  useCreateReply,
  useDeleteComment,
  useUpdateComment,
} from '../api/task-collaboration-hooks';
import { completeMention, suggestMentions } from '../mentions';
import type { Task, TaskComment } from '../types';

export function TaskComments({ task, canEdit }: Readonly<{ task: Task; canEdit: boolean }>) {
  const userId = useAuthStore((state) => state.user?.id);
  const members = useMembers(task.workspaceId).data ?? [];
  const comments = useComments(task.id);
  const createComment = useCreateComment(task.id);
  const createReply = useCreateReply(task.id);
  const updateComment = useUpdateComment(task.id);
  const deleteComment = useDeleteComment(task.id);
  // The one comment being edited or replied to, if any.
  const [active, setActive] = useState<{ id: string; mode: 'edit' | 'reply' } | null>(null);

  const all = comments.data ?? [];
  const close = () => setActive(null);

  const renderComment = (item: TaskComment) => {
    const author = members.find((member) => member.userId === item.authorId)?.user;
    const isReply = Boolean(item.parentCommentId);
    return (
      <div className="flex min-w-0 gap-3">
        <Avatar name={author?.name} src={author?.avatar} className="size-7 text-[10px]" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[var(--app-subtle)]">
            <span className="font-medium text-[var(--app-text)]">
              {author?.name ?? 'Former member'}
            </span>{' '}
            {new Date(item.createdAt).toLocaleString()}
            {item.editedAt ? ' (edited)' : ''}
          </p>
          {active?.id === item.id && active.mode === 'edit' ? (
            <CommentForm
              label="Edit comment"
              submitLabel="Save"
              initialValue={item.content}
              members={members}
              pending={updateComment.isPending}
              onCancel={close}
              onSubmit={(content) =>
                updateComment.mutate(
                  { commentId: item.id, input: { content } },
                  { onSuccess: close },
                )
              }
            />
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--app-text)]">
              {item.content}
            </p>
          )}
          <div className="mt-1 flex gap-3 text-xs text-[var(--app-subtle)]" hidden={!canEdit}>
            {isReply ? null : (
              <TextButton onClick={() => setActive({ id: item.id, mode: 'reply' })}>
                Reply
              </TextButton>
            )}
            {item.authorId === userId ? (
              <>
                <TextButton onClick={() => setActive({ id: item.id, mode: 'edit' })}>
                  Edit
                </TextButton>
                <TextButton
                  onClick={() => {
                    if (window.confirm('Delete this comment?')) deleteComment.mutate(item.id);
                  }}
                >
                  Delete
                </TextButton>
              </>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-soft)] p-4">
      <h3 className="inline-flex items-center gap-2 text-sm font-semibold">
        <MessageSquare className="size-4" />
        Comments
      </h3>
      {canEdit ? (
        <CommentForm
          label="Comment"
          submitLabel="Comment"
          members={members}
          pending={createComment.isPending}
          onSubmit={(content, reset) => createComment.mutate({ content }, { onSuccess: reset })}
        />
      ) : null}
      <div className="mt-4 space-y-4">
        {all
          .filter((item) => !item.parentCommentId)
          .map((item) => (
            <div key={item.id} className="space-y-3">
              {renderComment(item)}
              <div className="ml-10 space-y-3 empty:hidden">
                {all
                  .filter((reply) => reply.parentCommentId === item.id)
                  .map((reply) => (
                    <div key={reply.id}>{renderComment(reply)}</div>
                  ))}
                {active?.id === item.id && active.mode === 'reply' ? (
                  <CommentForm
                    label="Reply"
                    submitLabel="Reply"
                    members={members}
                    pending={createReply.isPending}
                    onCancel={close}
                    onSubmit={(content) =>
                      createReply.mutate(
                        { commentId: item.id, input: { content } },
                        { onSuccess: close },
                      )
                    }
                  />
                ) : null}
              </div>
            </div>
          ))}
        {comments.isError ? (
          <p className="text-sm text-[var(--app-subtle)]">Comments could not be loaded.</p>
        ) : comments.isSuccess && all.length === 0 ? (
          <p className="text-sm text-[var(--app-subtle)]">No comments yet.</p>
        ) : null}
      </div>
    </section>
  );
}

function TextButton({ children, onClick }: Readonly<{ children: string; onClick: () => void }>) {
  return (
    <button type="button" className="hover:text-[var(--app-text)]" onClick={onClick}>
      {children}
    </button>
  );
}

interface CommentFormProps {
  readonly label: string;
  readonly submitLabel: string;
  readonly initialValue?: string;
  readonly members: readonly WorkspaceMember[];
  readonly pending: boolean;
  readonly onCancel?: () => void;
  readonly onSubmit: (content: string, reset: () => void) => void;
}

function CommentForm({
  label,
  submitLabel,
  initialValue = '',
  members,
  pending,
  onCancel,
  onSubmit,
}: CommentFormProps) {
  const [content, setContent] = useState(initialValue);
  const names = members.flatMap((member) =>
    member.status === 'active' && member.user ? [member.user.name] : [],
  );
  const suggestions = suggestMentions(content, names);

  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (content.trim()) onSubmit(content.trim(), () => setContent(''));
      }}
    >
      <textarea
        aria-label={label}
        placeholder="Write a comment. Type @ to mention a teammate."
        value={content}
        maxLength={10000}
        rows={2}
        onChange={(event) => setContent(event.target.value)}
        className="w-full resize-y rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/65 px-3 py-2 text-sm text-[var(--app-text)] outline-none placeholder:text-[var(--app-subtle)] focus:border-[var(--app-accent)]"
      />
      {suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Mention suggestions" role="group">
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              className="rounded-md bg-[var(--app-bg)] px-2 py-1 text-xs hover:text-[var(--app-accent)]"
              onClick={() => setContent(completeMention(content, name))}
            >
              @{name}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!content.trim()} loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
