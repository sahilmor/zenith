import type { ProjectStatus, ProjectSummary, ProjectVisibility } from '@pm/types';
import type { ProjectDocument } from './models/project.model.js';

export const toProjectSummary = (project: ProjectDocument): ProjectSummary => {
  return {
    id: project.id,
    workspaceId: project.workspaceId.toString(),
    name: project.name,
    key: project.key,
    description: project.description ?? null,
    icon: project.icon ?? null,
    color: project.color ?? null,
    coverImage: project.coverImage ?? null,
    visibility: project.visibility as ProjectVisibility,
    teamIds: project.teamIds?.map(String) ?? null,
    status: project.status as ProjectStatus,
    ownerId: project.ownerId.toString(),
    createdBy: project.createdBy.toString(),
    archivedAt: project.archivedAt?.toISOString() ?? null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
};
