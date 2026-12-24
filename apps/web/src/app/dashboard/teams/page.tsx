'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { tableClass, tdClass, thClass } from '@/components/ui/table';
import { useProjects } from '@/features/projects/api/project-hooks';
import {
  useDeleteTeam,
  useMembers,
  useTeams,
  useWorkspaceRole,
  useWorkspaces,
} from '@/features/workspaces/api/workspace-hooks';
import { TeamDialog } from '@/features/workspaces/components/team-dialog';
import type { Team } from '@/features/workspaces/types';
import { cn } from '@/lib/utils';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function TeamsPage() {
  const [editing, setEditing] = useState<Team | 'new' | null>(null);
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const workspace = useWorkspaces().data?.find((item) => item.id === workspaceId);
  const teams = useTeams(workspaceId);
  const members = useMembers(workspaceId).data ?? [];
  const projects = useProjects(workspaceId).data ?? [];
  const deleteTeam = useDeleteTeam(workspaceId);
  const role = useWorkspaceRole(workspaceId);
  const canManage = role === 'owner' || role === 'admin';

  const projectsOf = (team: Team) =>
    projects.filter((project) => project.teamIds?.includes(team.id));
  const remove = (team: Team) => {
    const only = projectsOf(team).filter((project) => project.teamIds?.length === 1);
    const warning = only.length
      ? ` Only owners and admins will still see ${only.map((project) => project.name).join(', ')}.`
      : '';
    if (window.confirm(`Delete the team ${team.name}?${warning}`)) deleteTeam.mutate(team.id);
  };
  const newTeam = canManage ? <Button onClick={() => setEditing('new')}>New team</Button> : null;

  return (
    <main>
      <PageHeader
        crumb={workspace?.name ?? 'Workspace'}
        title="Teams"
        description="Give a project to a team, and only the people in it can see its cards."
        actions={teams.data?.length ? newTeam : null}
      />
      <div className="px-4 py-6 md:px-7">
        {teams.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-12 w-full" />
            ))}
          </div>
        ) : teams.isError ? (
          <ErrorState title="Unable to load teams" description="Please refresh and try again." />
        ) : teams.data?.length ? (
          <div className="app-scrollbar overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={cn(thClass, 'w-[40%]')}>
                    Team
                  </th>
                  <th scope="col" className={thClass}>
                    People
                  </th>
                  <th scope="col" className={thClass}>
                    Projects
                  </th>
                  <th scope="col" className={thClass}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {teams.data.map((team) => {
                  const people = members.filter((member) => member.teamIds.includes(team.id));
                  return (
                    <tr key={team.id}>
                      <td className={tdClass}>
                        <Link
                          href={`/dashboard/teams/${team.id}`}
                          className="text-lg font-semibold hover:underline"
                        >
                          {team.name}
                        </Link>
                      </td>
                      <td className={tdClass}>
                        <span className="flex items-center gap-2">
                          <span className="flex gap-0.5">
                            {people.slice(0, 4).map((member) => (
                              <Avatar
                                key={member.id}
                                name={member.user?.name}
                                src={member.user?.avatar}
                                className="size-7 text-[10px]"
                              />
                            ))}
                          </span>
                          {people.length}
                        </span>
                      </td>
                      <td className={tdClass}>{projectsOf(team).length}</td>
                      <td className={cn(tdClass, 'whitespace-nowrap pr-0 text-right')}>
                        {canManage ? (
                          <>
                            <Button
                              variant="quiet"
                              size="sm"
                              aria-label={`Edit ${team.name}`}
                              onClick={() => setEditing(team)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              aria-label={`Delete ${team.name}`}
                              className="ml-4 text-danger"
                              onClick={() => remove(team)}
                            >
                              Delete
                            </Button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No teams yet"
            description={
              canManage
                ? 'Make one, such as Frontend or Marketing, to share a project with only those people.'
                : 'An owner or admin can make teams, such as Frontend or Marketing.'
            }
            action={newTeam}
          />
        )}
      </div>
      {editing ? (
        <TeamDialog
          team={editing === 'new' ? null : editing}
          workspaceId={workspaceId}
          members={members}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </main>
  );
}
