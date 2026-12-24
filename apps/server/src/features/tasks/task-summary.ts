import type { TaskPriority, TaskStatus, TaskSummary } from '@pm/types';
import type { TaskDocument } from './models/task.model.js';

export const toTaskSummary = (task: TaskDocument): TaskSummary => {
  return {
    id: task.id,
    workspaceId: task.workspaceId.toString(),
    projectId: task.projectId.toString(),
    boardId: task.boardId.toString(),
    columnId: task.columnId.toString(),
    title: task.title,
    description: task.description ?? null,
    order: task.order,
    number: task.number ?? null,
    priority: task.priority as TaskPriority,
    status: task.status as TaskStatus,
    assigneeIds: task.assigneeIds.map((id) => id.toString()),
    reporterId: task.reporterId.toString(),
    labels: task.labels,
    dueDate: task.dueDate?.toISOString() ?? null,
    archived: task.archived,
    createdBy: task.createdBy.toString(),
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
};
