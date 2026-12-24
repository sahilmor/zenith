import type { BoardSummary, ColumnSummary } from '@pm/types';

export type Board = BoardSummary;
export type BoardColumn = ColumnSummary;

export interface CreateColumnInput {
  name: string;
  color?: string | null;
  limit?: number | null;
  done?: boolean;
}

export interface UpdateColumnInput {
  name?: string;
  color?: string | null;
  limit?: number | null;
  done?: boolean;
  archived?: boolean;
}
