import type {
  SubtaskSummary,
  TaskActivitySummary,
  TaskAttachmentSummary,
  TaskCommentSummary,
  TaskLabelSummary,
  TaskPriority,
  TaskStatus,
  TaskSummary,
  TaskWatcherSummary,
} from '@pm/types';

export type Task = TaskSummary;
export type Subtask = SubtaskSummary;
export type TaskComment = TaskCommentSummary;
export type TaskAttachment = TaskAttachmentSummary;
export type TaskActivity = TaskActivitySummary;
export type TaskLabel = TaskLabelSummary;
export type TaskWatcher = TaskWatcherSummary;
export type { TaskPriority, TaskStatus };

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: Exclude<TaskStatus, 'archived'>;
  assigneeIds?: string[];
  labels?: string[];
  dueDate?: string | null;
}

export interface UpdateTaskInput {
  columnId?: string;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  assigneeIds?: string[];
  labels?: string[];
  dueDate?: string | null;
}

export interface ReorderTaskColumnInput {
  columnId: string;
  taskIds: string[];
}

export interface ReorderTasksInput {
  boardId: string;
  columns: ReorderTaskColumnInput[];
}

export interface CreateSubtaskInput {
  title: string;
  completed?: boolean;
}

export interface UpdateSubtaskInput {
  title?: string;
  completed?: boolean;
  order?: number;
}

export interface CreateCommentInput {
  content: string;
}

export interface UpdateCommentInput {
  content: string;
}

export interface CreateLabelInput {
  name: string;
  color?: string;
}

export interface UpdateLabelInput {
  name?: string;
  color?: string;
}
