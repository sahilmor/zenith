'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { tableClass, tdClass, thClass } from '@/components/ui/table';
import { useColumns, useProjectBoard } from '@/features/boards/api/board-hooks';
import { useProject } from '@/features/projects/api/project-hooks';
import { useRealtimeRoom } from '@/features/realtime/hooks';
import { useArchivedTasks, useRestoreTask } from '@/features/tasks/api/task-hooks';
import { cardKey } from '@/features/tasks/components/task-card';
import { useWorkspaceRole, useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { cn } from '@/lib/utils';

/** As many as the server sends: `maxArchived` in task.service.ts. */
const MAX_ARCHIVED = 200;

export default function ArchivedCardsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const board = useProjectBoard(projectId);
  const project = useProject(projectId, board.isFetched);
  const workspace = useWorkspaces().data?.find((item) => item.id === project.data?.workspaceId);
  const role = useWorkspaceRole(project.data?.workspaceId);
  const columns = useColumns(board.data?.id).data ?? [];
  const cards = useArchivedTasks(board.data?.id);
  const restore = useRestoreTask();
  useRealtimeRoom('board', board.data?.id);
  const canRestore = project.data?.status === 'active' && Boolean(role) && role !== 'guest';

  return (
    <main>
      <PageHeader
        crumb={`${workspace?.name ?? 'Workspace'} / Projects / ${project.data?.key ?? ''}`}
        title="Archived cards"
        description={
          canRestore
            ? 'A card you restore goes back to the column it was in, comments and all.'
            : null
        }
        actions={
          <Button asChild variant="outline">
            <Link href={`/dashboard/projects/${projectId}`}>Back to board</Link>
          </Button>
        }
      />
      <div className="max-w-5xl px-4 py-6 md:px-7">
        {board.isError || cards.isError ? (
          <ErrorState
            title="Unable to load the archived cards"
            description="Please refresh and try again."
          />
        ) : !cards.data ? (
          <div aria-busy="true" className="space-y-3">
            <span className="sr-only">Loading the archived cards</span>
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-11 w-full" />
            ))}
          </div>
        ) : cards.data.length === 0 ? (
          <EmptyState
            title="Nothing archived"
            description="Cards you archive on the board are kept here, so you can bring them back."
          />
        ) : (
          <>
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={cn(thClass, 'w-full')}>
                    Card
                  </th>
                  <th scope="col" className={cn(thClass, 'hidden sm:table-cell')}>
                    Column
                  </th>
                  <th scope="col" className={cn(thClass, 'hidden sm:table-cell')}>
                    Archived
                  </th>
                  <th scope="col" className={cn(thClass, 'pr-0')}>
                    <span className="sr-only">Restore</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cards.data.map((card) => (
                  <tr key={card.id}>
                    <td className={tdClass}>
                      <span className="block text-xs font-semibold text-muted">
                        {cardKey(project.data?.key, card.number)}
                      </span>
                      <Link
                        href={`/dashboard/projects/${projectId}?taskId=${card.id}`}
                        className="break-words font-semibold hover:underline"
                      >
                        {card.title}
                      </Link>
                    </td>
                    <td className={cn(tdClass, 'hidden whitespace-nowrap sm:table-cell')}>
                      {columns.find((column) => column.id === card.columnId)?.name}
                    </td>
                    <td className={cn(tdClass, 'hidden whitespace-nowrap sm:table-cell')}>
                      {new Date(card.updatedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className={cn(tdClass, 'pr-0 text-right')}>
                      {canRestore ? (
                        <Button
                          variant="outline"
                          aria-label={`Restore ${card.title}`}
                          loading={restore.isPending && restore.variables.id === card.id}
                          onClick={() => restore.mutate(card)}
                        >
                          Restore
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {cards.data.length >= MAX_ARCHIVED ? (
              <p className="mt-4 text-sm text-muted">
                These are the {MAX_ARCHIVED} cards archived last.
              </p>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
