'use client';

import Link from 'next/link';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { useProjects } from '@/features/projects/api/project-hooks';
import { CardTable } from '@/features/tasks/components/card-table';
import { groupByDue } from '@/features/tasks/open-cards';
import { useMyCards, useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function MyWorkPage() {
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const workspace = useWorkspaces().data?.find((item) => item.id === workspaceId);
  const projects = useProjects(workspaceId).data ?? [];
  const cards = useMyCards(workspaceId);

  return (
    <main>
      <PageHeader
        crumb={workspace?.name ?? 'Workspace'}
        title="My work"
        description="Every open card with your name on it, from all projects."
      />
      <div className="max-w-5xl px-4 py-6 md:px-7">
        {cards.isError ? (
          <ErrorState
            title="Unable to load your cards"
            description="Please refresh and try again."
          />
        ) : !cards.data ? (
          <div aria-busy="true" className="space-y-3">
            <span className="sr-only">Loading your cards</span>
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-11 w-full" />
            ))}
          </div>
        ) : cards.data.length === 0 ? (
          <EmptyState
            title="Nothing on your list"
            description="Cards show here once your name is on them, until they are done."
            action={
              <Button asChild variant="outline">
                <Link href="/dashboard/projects">All projects</Link>
              </Button>
            }
          />
        ) : (
          <CardTable groups={groupByDue(cards.data)} projects={projects} />
        )}
      </div>
    </main>
  );
}
