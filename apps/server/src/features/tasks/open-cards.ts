import type { OpenCard } from '@pm/types';
import type { Types } from 'mongoose';
import { openColumn } from '../boards/done-column.js';
import { ColumnModel, type Column } from '../boards/models/column.model.js';
import { TaskModel, type Task } from './models/task.model.js';

/**
 * Cards that still need doing in these projects, of one person if given. The caller has checked who
 * may see the projects. The column comes along with the card, so this is one trip to the database.
 */
export const listOpenCards = async (
  projectIds: Types.ObjectId[],
  assigneeId?: Types.ObjectId,
): Promise<OpenCard[]> => {
  if (projectIds.length === 0) return [];
  const cards = await TaskModel.aggregate<Task & { _id: Types.ObjectId; column: Column }>([
    {
      $match: {
        projectId: { $in: projectIds },
        archived: false,
        // Finished, whatever column it is in. The board never calls these late either.
        status: { $ne: 'done' },
        ...(assigneeId ? { assigneeIds: assigneeId } : {}),
      },
    },
    {
      $lookup: {
        from: ColumnModel.collection.name,
        localField: 'columnId',
        foreignField: '_id',
        as: 'column',
      },
    },
    { $unwind: '$column' },
    { $match: openColumn },
    { $project: { description: 0 } },
  ]);
  return cards.map((card) => ({
    id: card._id.toString(),
    projectId: card.projectId.toString(),
    number: card.number ?? null,
    title: card.title,
    priority: card.priority,
    status: card.status,
    assigneeIds: card.assigneeIds.map(String),
    dueDate: card.dueDate?.toISOString() ?? null,
    columnName: card.column.name,
  }));
};
