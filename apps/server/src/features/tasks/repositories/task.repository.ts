import type { TaskPriority, TaskStatus } from '@pm/types';
import type { Types } from 'mongoose';
import { SubtaskModel, type SubtaskDocument } from '../models/subtask.model.js';
import { TaskModel, type TaskDocument } from '../models/task.model.js';

export class TaskRepository {
  public async create(input: {
    workspaceId: Types.ObjectId;
    projectId: Types.ObjectId;
    boardId: Types.ObjectId;
    columnId: Types.ObjectId;
    title: string;
    description?: string | null;
    order: number;
    priority?: TaskPriority;
    status?: TaskStatus;
    assigneeIds?: Types.ObjectId[];
    reporterId: Types.ObjectId;
    labels?: string[];
    dueDate?: Date | null;
    number?: number | null;
    createdBy: Types.ObjectId;
  }): Promise<TaskDocument> {
    return TaskModel.create(input) as Promise<TaskDocument>;
  }

  public async findById(taskId: Types.ObjectId): Promise<TaskDocument | null> {
    return TaskModel.findById(taskId).exec() as Promise<TaskDocument | null>;
  }

  public async listByColumn(columnId: Types.ObjectId): Promise<TaskDocument[]> {
    return TaskModel.find({ columnId, archived: false })
      .sort({ order: 1, createdAt: 1 })
      .exec() as Promise<TaskDocument[]>;
  }

  public async listByBoard(boardId: Types.ObjectId): Promise<TaskDocument[]> {
    return TaskModel.find({ boardId, archived: false })
      .sort({ columnId: 1, order: 1, createdAt: 1 })
      .exec() as Promise<TaskDocument[]>;
  }

  /** What was archived last comes first. Nothing changes a card once it is archived. */
  public async listArchived(boardId: Types.ObjectId, limit: number): Promise<TaskDocument[]> {
    return TaskModel.find({ boardId, archived: true })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .exec() as Promise<TaskDocument[]>;
  }

  public async nextOrder(columnId: Types.ObjectId): Promise<number> {
    const task = await TaskModel.findOne({ columnId, archived: false }).sort({ order: -1 }).exec();
    return task ? task.order + 1 : 0;
  }

  public async update(
    taskId: Types.ObjectId,
    update: Record<string, unknown>,
  ): Promise<TaskDocument | null> {
    return TaskModel.findByIdAndUpdate(taskId, update, {
      new: true,
    }).exec() as Promise<TaskDocument | null>;
  }

  /** Puts any number of cards in their places with one trip to the database. */
  public async place(
    cards: { task: TaskDocument; columnId: Types.ObjectId; order: number }[],
  ): Promise<void> {
    if (cards.length === 0) return;
    await TaskModel.bulkWrite(
      cards.map(({ task, columnId, order }) => ({
        updateOne: { filter: { _id: task._id }, update: { $set: { columnId, order } } },
      })),
    );
  }
}

export class SubtaskRepository {
  public async create(input: {
    taskId: Types.ObjectId;
    title: string;
    completed?: boolean;
    order: number;
  }): Promise<SubtaskDocument> {
    return SubtaskModel.create(input) as Promise<SubtaskDocument>;
  }

  public async findById(subtaskId: Types.ObjectId): Promise<SubtaskDocument | null> {
    return SubtaskModel.findById(subtaskId).exec() as Promise<SubtaskDocument | null>;
  }

  public async listByTask(taskId: Types.ObjectId): Promise<SubtaskDocument[]> {
    return SubtaskModel.find({ taskId }).sort({ order: 1, createdAt: 1 }).exec() as Promise<
      SubtaskDocument[]
    >;
  }

  public async nextOrder(taskId: Types.ObjectId): Promise<number> {
    const subtask = await SubtaskModel.findOne({ taskId }).sort({ order: -1 }).exec();
    return subtask ? subtask.order + 1 : 0;
  }

  public async update(
    subtaskId: Types.ObjectId,
    update: Record<string, unknown>,
  ): Promise<SubtaskDocument | null> {
    return SubtaskModel.findByIdAndUpdate(subtaskId, update, {
      new: true,
    }).exec() as Promise<SubtaskDocument | null>;
  }

  public async delete(subtaskId: Types.ObjectId): Promise<SubtaskDocument | null> {
    return SubtaskModel.findByIdAndDelete(subtaskId).exec() as Promise<SubtaskDocument | null>;
  }
}
