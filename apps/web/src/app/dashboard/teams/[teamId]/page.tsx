'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { sectionTitleClass } from '@/components/ui/table';
import { useProjects } from '@/features/projects/api/project-hooks';
import { CreateProjectDialog } from '@/features/projects/components/create-project-dialog';
import { CardTable } from '@/features/tasks/components/card-table';
import { isOverdue } from '@/features/tasks/due-date';
import { byUrgency, cardsOf, NOBODY } from '@/features/tasks/open-cards';
import {
  useMembers,
  useTeamCards,
  useTeams,
  useWorkspaceRole,
  useWorkspaces,
} from '@/features/workspaces/api/workspace-hooks';
import { TeamDialog } from '@/features/workspaces/components/team-dialog';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

const rowClass =
  'flex w-full min-w-0 items-center gap-3 border-b border-soft px-2 py-2.5 text-left';

export default function TeamPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const [person, setPerson] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const workspace = useWorkspaces().data?.find((item) => item.id === workspaceId);
  const teams = useTeams(workspaceId);
  const team = teams.data?.find((item) => item.id === teamId);
  const members = useMembers(workspaceId).data ?? [];
  const allProjects = useProjects(workspaceId);
  const projects = (allProjects.data ?? []).filter(
    (project) => project.status === 'active' && project.teamIds?.includes(teamId),
  );
  const loaded = useTeamCards(workspaceId, teamId);
  const cards = useMemo(() => [...(loaded.data ?? [])].sort(byUrgency), [loaded.data]);
  const role = useWorkspaceRole(workspaceId);
  const myUserId = useAuthStore((state) => state.user?.id);

  if (teams.isSuccess && !team)
    return (
      <main>
        <PageHeader
          title="Team"
          actions={
            <Button asChild variant="outline">
              <Link href="/dashboard/teams">All teams</Link>
            </Button>
          }
        />
        <div className="px-4 pt-5 md:px-7">
          <ErrorState
            title="This team isn't here"
            description="It was deleted, or it is in another workspace."
          />
        </div>
      </main>
    );

  const people = members.filter((member) => member.teamIds.includes(teamId));
  const inTeam = people.some((member) => member.userId === myUserId);
  const canManage = role === 'owner' || role === 'admin';
  // Managers make projects too, but only for a team they are in.
  const canCreate = canManage || (role === 'manager' && inTeam);
  const shown = cardsOf(cards, person);
  const choices = [
    { id: null, name: 'Everyone', member: null },
    ...people.map((member) => ({
      id: member.userId,
      name: member.user?.name ?? 'Member',
      member,
    })),
    ...(cardsOf(cards, NOBODY).length > 0 || person === NOBODY
      ? [{ id: NOBODY, name: 'Nobody yet', member: null }]
      : []),
  ];

  return (
    <main>
      <PageHeader
        crumb={`${workspace?.name ?? 'Workspace'} / Teams`}
        title={team?.name ?? 'Team'}
        actions={
          <>
            {canManage && team ? (
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit team
              </Button>
            ) : null}
            {canCreate && team ? (
              <Button onClick={() => setCreating(true)}>New project</Button>
            ) : null}
          </>
        }
      />
      <div className="grid gap-10 px-4 py-6 md:px-7 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="grid content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
          <section>
            <h2 className={sectionTitleClass}>People {people.length}</h2>
            <div role="group" aria-label="Whose cards to show">
              {choices.map(({ id, name, member }) => {
                const theirs = cardsOf(cards, id);
                const late = theirs.filter((card) => isOverdue(card)).length;
                const on = person === id;
                return (
                  <button
                    key={id ?? 'everyone'}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPerson(on ? null : id)}
                    className={cn(
                      rowClass,
                      'cursor-pointer',
                      on ? 'bg-ink text-bg' : 'hover:bg-surface',
                    )}
                  >
                    {member ? (
                      <Avatar
                        name={member.user?.name}
                        src={member.user?.avatar}
                        className="size-7 text-[10px]"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                    {late > 0 ? (
                      <span className="shrink-0 bg-danger px-1.5 py-px text-xs font-extrabold text-bg">
                        {late} late
                      </span>
                    ) : null}
                    <span className="shrink-0 text-lg font-extrabold leading-none">
                      {theirs.length}
                      <span className="sr-only"> open cards</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {team && people.length === 0 ? (
              <p className="mt-3 text-[15px] text-muted">
                Nobody is in this team yet.
                {canManage ? ' Add people with Edit team.' : ''}
              </p>
            ) : null}
          </section>
          <section>
            <h2 className={sectionTitleClass}>Projects {projects.length}</h2>
            {projects.map((project) => (
              <Link
                key={project.id}
                href={`/dashboard/projects/${project.id}`}
                className={cn(rowClass, 'hover:bg-surface')}
              >
                <span className="w-10 shrink-0 truncate text-xs font-semibold text-muted">
                  {project.key}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{project.name}</span>
                <span className="shrink-0 text-lg font-extrabold leading-none">
                  {cards.filter((card) => card.projectId === project.id).length}
                  <span className="sr-only"> open cards</span>
                </span>
              </Link>
            ))}
            {allProjects.isSuccess && projects.length === 0 ? (
              <p className="text-[15px] leading-normal text-muted">
                {canManage || inTeam
                  ? "No project is for this team yet. Choose the team in a project's settings, under Who can see it."
                  : "You're not in this team, so its projects and cards don't show here."}
              </p>
            ) : null}
          </section>
        </div>
        <section className="min-w-0">
          <h2 className={sectionTitleClass}>Open cards {shown.length}</h2>
          {loaded.isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <Skeleton key={item} className="h-11 w-full" />
              ))}
            </div>
          ) : loaded.isError ? (
            <ErrorState
              title="Unable to load the cards"
              description="Please refresh and try again."
            />
          ) : shown.length === 0 ? (
            <EmptyState
              title={person ? 'Nothing open here' : 'No open cards'}
              description="Cards from this team's projects show here until they are done."
            />
          ) : (
            <CardTable groups={[{ cards: shown }]} projects={projects} members={members} />
          )}
        </section>
      </div>
      {editing && team ? (
        <TeamDialog
          team={team}
          workspaceId={workspaceId}
          members={members}
          onClose={() => setEditing(false)}
        />
      ) : null}
      {creating ? (
        <CreateProjectDialog
          open
          workspaceId={workspaceId}
          forTeam={teamId}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </main>
  );
}
