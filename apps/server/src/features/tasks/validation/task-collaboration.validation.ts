import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const commentBody = z.object({ content: z.string().trim().min(1).max(10000) });

export const commentParamsSchema = z.object({
  params: z.object({ commentId: objectId }),
});

export const createCommentSchema = z.object({
  params: z.object({ taskId: objectId }),
  body: commentBody,
});

/** Used for both editing a comment and replying to one. */
export const commentWriteSchema = z.object({
  params: z.object({ commentId: objectId }),
  body: commentBody,
});

export type CommentInput = z.infer<typeof commentBody>;
