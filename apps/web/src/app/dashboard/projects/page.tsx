'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { tableClass, tdClass, thClass } from '@/components/ui/table';
import { useProjects } from '@/features/projects/api/project-hooks';
import { CreateProjectDialog } from '@/features/projects/components/create-project-dialog';
import {
  useTeams,
  useWorkspaceRole,
  useWorkspaces,
} from '@/features/workspaces/api/workspace-hooks';
import { TeamTags } from '@/features/workspaces/components/team-tags';
import { cn } from '@/lib/utils';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function ProjectsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const workspace = useWorkspaces().data?.find((item) => item.id === workspaceId);
  const projects = useProjects(workspaceId);
  const teams = useTeams(workspaceId).data ?? [];
  const role = useWorkspaceRole(workspaceId);
  const canManage = ['owner', 'admin', 'manager'].includes(role ?? '');
  const all = projects.data ?? [];
  const items = all.filter((project) => project.status === tab);
  const count = (status: string) => all.filter((project) => project.status === status).length;

  return (
    <main>
      <PageHeader
        crumb={workspace?.name ?? 'Workspace'}
        title="Projects"
        description="Each project has one shared board."
        actions={
          canManage ? <Button onClick={() => setCreateOpen(true)}>New project</Button> : null
        }
      />
      <div className="flex flex-col gap-5 px-4 py-6 md:px-7">
        <Segmented
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'active', label: `Open ${count('active')}` },
            { value: 'archived', label: `Archived ${count('archived')}` },
          ]}
        />
        {projects.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-12 w-full" />
            ))}
          </div>
        ) : projects.isError ? (
          <ErrorState title="Unable to load projects" description="Please refresh and try again." />
        ) : items.length === 0 ? (
          <EmptyState
            title={tab === 'active' ? 'No projects yet' : 'Nothing archived'}
            description={
              tab === 'active'
                ? 'Create a project to get its board.'
                : 'Archived projects show here. Restore one from its settings.'
            }
            action={
              tab === 'active' && canManage ? (
                <Button onClick={() => setCreateOpen(true)}>New project</Button>
              ) : null
            }
          />
        ) : (
          <div className="app-scrollbar overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={cn(thClass, 'w-1/2')}>
                    Project
                  </th>
                  <th scope="col" className={thClass}>
                    Key
                  </th>
                  {teams.length > 0 ? (
                    <th scope="col" className={thClass}>
                      Who can see it
                    </th>
                  ) : null}
                  <th scope="col" className={thClass}>
                    Updated
                  </th>
                  <th scope="col" className={thClass}>
                    <span className="sr-only">Settings</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((project) => (
                  <tr key={project.id}>
                    <td className={tdClass}>
                      <Link
                        href={`/dashboard/projects/${project.id}`}
                        className="text-lg font-semibold hover:underline"
                      >
                        {project.name}
                      </Link>
                      {project.description ? (
                        <p className="line-clamp-1 text-sm text-muted">{project.description}</p>
                      ) : null}
                    </td>
                    <td className={cn(tdClass, 'font-semibold')}>{project.key}</td>
                    {teams.length > 0 ? (
                      <td className={cn(tdClass, 'text-sm')}>
                        {project.teamIds?.length ? (
                          <TeamTags teams={teams} ids={project.teamIds} />
                        ) : (
                          <span className="whitespace-nowrap text-muted">
                            {project.teamIds ? 'Owners and admins' : 'Everyone'}
                          </span>
                        )}
                      </td>
                    ) : null}
                    <td className={cn(tdClass, 'whitespace-nowrap text-muted')}>
                      {new Date(project.updatedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className={cn(tdClass, 'pr-0 text-right')}>
                      <Link
                        href={`/dashboard/projects/${project.id}/settings`}
                        className="text-sm font-semibold hover:underline"
                      >
                        Settings
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <CreateProjectDialog
        open={createOpen}
        workspaceId={workspaceId}
        onClose={() => setCreateOpen(false)}
      />
    </main>
  );
}
