'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { SettingsSection } from '@/components/common/settings-section';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/check-list';
import { controlClass, Input, Textarea } from '@/components/ui/input';
import { tableClass, tdClass, thClass } from '@/components/ui/table';
import {
  useColumns,
  useDeleteColumn,
  useProjectBoard,
  useUpdateColumn,
} from '@/features/boards/api/board-hooks';
import { CreateColumnDialog } from '@/features/boards/components/create-column-dialog';
import {
  useArchiveProject,
  useDeleteProject,
  useProject,
  useRestoreProject,
  useUpdateProject,
} from '@/features/projects/api/project-hooks';
import { ProjectAudience } from '@/features/projects/components/project-audience';
import { ProjectDangerDialog } from '@/features/projects/components/project-danger-dialog';
import {
  useTeams,
  useWorkspaceRole,
  useWorkspaces,
} from '@/features/workspaces/api/workspace-hooks';
import { cn } from '@/lib/utils';

type DangerAction = 'archive' | 'restore' | 'delete';

export default function ProjectSettingsPage() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const project = useProject(params.projectId);
  const workspace = useWorkspaces().data?.find((item) => item.id === project.data?.workspaceId);
  const updateProject = useUpdateProject(params.projectId);
  const archiveProject = useArchiveProject();
  const restoreProject = useRestoreProject();
  const deleteProject = useDeleteProject();
  const board = useProjectBoard(params.projectId);
  const columns = (useColumns(board.data?.id).data ?? []).filter((column) => !column.archived);
  const updateColumn = useUpdateColumn(board.data?.id);
  const deleteColumn = useDeleteColumn(board.data?.id);
  const role = useWorkspaceRole(project.data?.workspaceId);
  // Members and guests can look, but only managers can change the project.
  const canManage = ['owner', 'admin', 'manager'].includes(role ?? '');
  const archived = project.data?.status === 'archived';
  const [dangerAction, setDangerAction] = useState<DangerAction | null>(null);
  const [columnOpen, setColumnOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [teamIds, setTeamIds] = useState<string[] | null>(null);
  const teams = useTeams(project.data?.workspaceId).data ?? [];

  useEffect(() => {
    if (!project.data) return;
    setName(project.data.name);
    setDescription(project.data.description ?? '');
  }, [project.data]);
  // On its own, so saving the name doesn't undo a choice of teams that isn't saved yet.
  const savedTeamIds = project.data?.teamIds;
  useEffect(() => setTeamIds(savedTeamIds ?? null), [savedTeamIds]);

  const confirmDanger = () => {
    if (!project.data || !dangerAction) return;
    const done = { onSuccess: () => setDangerAction(null) };
    if (dangerAction === 'archive') archiveProject.mutate(project.data, done);
    else if (dangerAction === 'restore') restoreProject.mutate(project.data, done);
    else
      deleteProject.mutate(project.data, {
        onSuccess: () => router.replace('/dashboard/projects'),
      });
  };

  return (
    <main>
      <PageHeader
        crumb={`${workspace?.name ?? 'Workspace'} / Projects / ${project.data?.key ?? ''}`}
        title="Project settings"
        description={
          canManage ? null : 'Only workspace owners, admins and managers can change this project.'
        }
        actions={
          <Button
            variant="outline"
            onClick={() => router.push(`/dashboard/projects/${params.projectId}`)}
          >
            Back to board
          </Button>
        }
      />
      <div className="flex max-w-5xl flex-col gap-10 px-4 py-6 md:px-7">
        {project.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : project.isError ? (
          <ErrorState title="Unable to load project" description="Please refresh and try again." />
        ) : project.data ? (
          <>
            <SettingsSection title="General">
              <fieldset disabled={!canManage || archived} className="flex flex-col gap-4">
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-4">
                  <Input
                    label="Name"
                    value={name}
                    maxLength={120}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <Input
                    label="Short key"
                    value={project.data.key}
                    disabled
                    hint="Can't be changed."
                  />
                </div>
                <Textarea
                  label="Description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </fieldset>
              {canManage && !archived ? (
                <Button
                  className="self-start"
                  loading={updateProject.isPending}
                  disabled={name.trim().length < 2}
                  onClick={() =>
                    updateProject.mutate({
                      name: name.trim(),
                      description: description.trim() ? description : null,
                    })
                  }
                >
                  Save changes
                </Button>
              ) : null}
            </SettingsSection>

            <SettingsSection
              title="Who can see it"
              description="Teams decide who sees a project. Roles decide what they can do in it."
            >
              {teams.length > 0 || teamIds ? (
                <ProjectAudience
                  teams={teams}
                  value={teamIds}
                  onChange={setTeamIds}
                  disabled={!canManage || archived}
                />
              ) : (
                <p className="text-[15px] leading-normal">
                  Everyone in this workspace can see it. To limit it,{' '}
                  {role === 'owner' || role === 'admin' ? (
                    <>
                      make a team first, under{' '}
                      <Link href="/dashboard/workspace/members" className="font-semibold underline">
                        Members
                      </Link>
                      .
                    </>
                  ) : (
                    'ask an owner or admin to make a team first.'
                  )}
                </p>
              )}
              {canManage && !archived && (teams.length > 0 || teamIds) ? (
                <Button
                  className="self-start"
                  loading={updateProject.isPending}
                  disabled={
                    teamIds?.length === 0 ||
                    [...(teamIds ?? ['everyone'])].sort().join() ===
                      [...(project.data.teamIds ?? ['everyone'])].sort().join()
                  }
                  onClick={() => updateProject.mutate({ teamIds })}
                >
                  Save who can see it
                </Button>
              ) : null}
            </SettingsSection>

            <SettingsSection
              title="Columns"
              description="Rename a column, set a card limit, or say that cards in it are done. The count on the board turns red past the limit. Done cards are never late."
            >
              <div className="app-scrollbar overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th scope="col" className={cn(thClass, 'w-[60%]')}>
                        Name
                      </th>
                      <th scope="col" className={thClass}>
                        Card limit
                      </th>
                      <th scope="col" className={thClass}>
                        Done
                      </th>
                      <th scope="col" className={thClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {columns.map((column) => (
                      <tr key={`${column.id}${column.name}${column.limit}${column.done}`}>
                        <td className={tdClass}>
                          <input
                            aria-label={`Name of ${column.name}`}
                            defaultValue={column.name}
                            disabled={!canManage || archived}
                            maxLength={80}
                            onBlur={(event) => {
                              const value = event.target.value.trim();
                              if (value === column.name) return;
                              if (value.length < 2) event.target.value = column.name;
                              else
                                updateColumn.mutate({
                                  columnId: column.id,
                                  input: { name: value },
                                });
                            }}
                            className={cn(controlClass, 'py-1.5 font-semibold')}
                          />
                        </td>
                        <td className={tdClass}>
                          <input
                            aria-label={`Card limit for ${column.name}`}
                            type="number"
                            min={1}
                            placeholder="None"
                            defaultValue={column.limit ?? ''}
                            disabled={!canManage || archived}
                            onBlur={(event) => {
                              const limit = event.target.value ? Number(event.target.value) : null;
                              if (limit !== column.limit)
                                updateColumn.mutate({ columnId: column.id, input: { limit } });
                            }}
                            className={cn(controlClass, 'w-24 py-1.5')}
                          />
                        </td>
                        <td className={tdClass}>
                          <Checkbox
                            aria-label={`Cards in ${column.name} are done`}
                            defaultChecked={column.done}
                            disabled={!canManage || archived}
                            onChange={(event) =>
                              updateColumn.mutate({
                                columnId: column.id,
                                input: { done: event.target.checked },
                              })
                            }
                          />
                        </td>
                        <td className={cn(tdClass, 'pr-0 text-right')}>
                          {canManage && !archived ? (
                            <Button
                              variant="quiet"
                              size="sm"
                              className="text-danger"
                              onClick={() => {
                                if (window.confirm(`Archive the column "${column.name}"?`))
                                  deleteColumn.mutate(column.id);
                              }}
                            >
                              Archive
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {canManage && !archived ? (
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => setColumnOpen(true)}
                >
                  Add column
                </Button>
              ) : null}
            </SettingsSection>

            {canManage ? (
              <>
                <SettingsSection
                  title={archived ? 'Restore' : 'Archive'}
                  description={
                    archived
                      ? 'Make the board editable again.'
                      : 'The board stays visible, but read-only, until you restore it.'
                  }
                >
                  <Button
                    variant={archived ? 'primary' : 'danger-outline'}
                    className="self-start"
                    onClick={() => setDangerAction(archived ? 'restore' : 'archive')}
                  >
                    {archived ? 'Restore project' : 'Archive project'}
                  </Button>
                </SettingsSection>
                <SettingsSection
                  danger
                  title="Delete"
                  description="Removes the board and every card for good."
                >
                  <Button
                    variant="danger"
                    className="self-start"
                    onClick={() => setDangerAction('delete')}
                  >
                    Delete project
                  </Button>
                </SettingsSection>
              </>
            ) : null}
          </>
        ) : null}
      </div>
      <ProjectDangerDialog
        action={dangerAction}
        project={project.data ?? null}
        loading={archiveProject.isPending || restoreProject.isPending || deleteProject.isPending}
        onClose={() => setDangerAction(null)}
        onConfirm={confirmDanger}
      />
      <CreateColumnDialog
        open={columnOpen}
        boardId={board.data?.id ?? null}
        onClose={() => setColumnOpen(false)}
      />
    </main>
  );
}
