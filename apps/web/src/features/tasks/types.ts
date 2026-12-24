import type {
  OpenCard,
  SubtaskSummary,
  TaskActivitySummary,
  TaskCommentSummary,
  TaskPriority,
  TaskStatus,
  TaskSummary,
} from '@pm/types';

export type Task = TaskSummary;
export type Subtask = SubtaskSummary;
export type TaskComment = TaskCommentSummary;
export type TaskActivity = TaskActivitySummary;
export type { OpenCard, TaskPriority, TaskStatus };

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
