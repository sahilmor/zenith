import type { ProjectSummary, ProjectVisibility } from '@pm/types';

export type Project = ProjectSummary;

export interface CreateProjectInput {
  name: string;
  key: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  coverImage?: string | null;
  visibility?: ProjectVisibility;
  /** The teams it is for, or null for everyone in the workspace. */
  teamIds?: string[] | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  coverImage?: string | null;
  visibility?: ProjectVisibility;
  /** The teams it is for, or null for everyone in the workspace. */
  teamIds?: string[] | null;
  ownerId?: string;
}
