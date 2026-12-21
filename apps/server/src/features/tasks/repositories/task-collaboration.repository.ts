import type { Types } from 'mongoose';
import { CommentModel, type CommentDocument } from '../models/comment.model.js';
import { TaskActivityModel, type TaskActivityDocument } from '../models/task-activity.model.js';

export class CommentRepository {
  public async create(input: {
    taskId: Types.ObjectId;
    parentCommentId?: Types.ObjectId | null;
    authorId: Types.ObjectId;
    content: string;
    mentionedUserIds: Types.ObjectId[];
  }): Promise<CommentDocument> {
    return CommentModel.create(input) as Promise<CommentDocument>;
  }

  public async findById(commentId: Types.ObjectId): Promise<CommentDocument | null> {
    return CommentModel.findById(commentId).exec() as Promise<CommentDocument | null>;
  }

  public async listByTask(taskId: Types.ObjectId): Promise<CommentDocument[]> {
    return CommentModel.find({ taskId }).sort({ createdAt: 1 }).exec() as Promise<
      CommentDocument[]
    >;
  }

  public async update(
    commentId: Types.ObjectId,
    content: string,
    mentionedUserIds: Types.ObjectId[],
  ) {
    return CommentModel.findByIdAndUpdate(
      commentId,
      { content, mentionedUserIds, editedAt: new Date() },
      { new: true },
    ).exec() as Promise<CommentDocument | null>;
  }

  /** Deletes a comment together with its replies, which cannot be shown without it. */
  public async deleteThread(commentId: Types.ObjectId): Promise<void> {
    await CommentModel.deleteMany({
      $or: [{ _id: commentId }, { parentCommentId: commentId }],
    }).exec();
  }
}

export class TaskActivityRepository {
  public async create(input: {
    workspaceId: Types.ObjectId;
    projectId: Types.ObjectId;
    boardId: Types.ObjectId;
    taskId: Types.ObjectId;
    userId: Types.ObjectId;
    action: string;
    metadata?: Record<string, unknown>;
  }): Promise<TaskActivityDocument> {
    return TaskActivityModel.create(input) as Promise<TaskActivityDocument>;
  }

  public async listByTask(taskId: Types.ObjectId): Promise<TaskActivityDocument[]> {
    return TaskActivityModel.find({ taskId }).sort({ createdAt: -1 }).exec() as Promise<
      TaskActivityDocument[]
    >;
  }
}
