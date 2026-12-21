'use client';

import Link from 'next/link';
import { Archive, KanbanSquare, Plus, Settings } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  useColumns,
  useDeleteColumn,
  useProjectBoard,
  useUpdateColumn,
} from '@/features/boards/api/board-hooks';
import { CreateColumnDialog } from '@/features/boards/components/create-column-dialog';
import { useProject } from '@/features/projects/api/project-hooks';
import { usePresence, useRealtimeRoom } from '@/features/realtime/hooks';
import { useBoardTasks, useReorderTasks, useTask } from '@/features/tasks/api/task-hooks';
import { CreateTaskDialog } from '@/features/tasks/components/create-task-dialog';
import { KanbanBoard } from '@/features/tasks/components/kanban-board';
import { TaskDetailsDrawer } from '@/features/tasks/components/task-details-drawer';
import { toReorderColumnsInput } from '@/features/tasks/dnd/task-ordering';
import { useWorkspaceRole } from '@/features/workspaces/api/workspace-hooks';
import { useWorkspaceStore } from '@/stores/workspace-store';

// The open task lives in the address, so notification links and the Back button both work.
const showTask = (taskId: string | null) =>
  window.history.pushState(
    null,
    '',
    taskId ? `${window.location.pathname}?taskId=${taskId}` : window.location.pathname,
  );
const closeTask = () => showTask(null);

export default function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const taskId = useSearchParams().get('taskId');
  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [taskColumnId, setTaskColumnId] = useState<string | null>(null);
  const setLastProjectId = useWorkspaceStore((state) => state.setLastProjectId);
  const project = useProject(projectId);
  const role = useWorkspaceRole(project.data?.workspaceId);
  const board = useProjectBoard(projectId);
  const columns = useColumns(board.data?.id);
  const updateColumn = useUpdateColumn(board.data?.id);
  const deleteColumn = useDeleteColumn(board.data?.id);
  const activeColumns = useMemo(
    () => (columns.data ?? []).filter((column) => !column.archived),
    [columns.data],
  );
  const boardTasks = useBoardTasks(
    activeColumns.map((column) => column.id),
    board.data?.id,
  );
  const reorderTasks = useReorderTasks();
  const openTask = useTask(taskId);
  const task = openTask.data ?? boardTasks.data.find((item) => item.id === taskId) ?? null;
  useRealtimeRoom('board', board.data?.id);
  const online = usePresence('board', board.data?.id)?.users.length ?? 0;

  useEffect(() => {
    if (board.data) setLastProjectId(projectId);
  }, [board.data, projectId, setLastProjectId]);

  const archived = project.data?.status === 'archived';
  const canManage = !archived && ['owner', 'admin', 'manager'].includes(role ?? '');
  const canEdit = !archived && Boolean(role) && role !== 'guest';
  const loading = project.isLoading || board.isLoading || columns.isLoading || boardTasks.isLoading;
  const failed = project.isError || board.isError || columns.isError || boardTasks.isError;

  return (
    <main className="px-4 py-6 text-[var(--app-text)] md:px-8">
      <div className="space-y-6">
        <PageHeader
          eyebrow={project.data?.key ?? 'Project'}
          title={project.data?.name ?? 'Board'}
          description={project.data?.description ?? ''}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              {online > 0 ? (
                <span className="rounded-lg border border-[var(--app-border)] px-2.5 py-1.5 text-xs text-[var(--app-muted)]">
                  {online} online
                </span>
              ) : null}
              {canManage ? (
                <Button
                  variant="secondary"
                  onClick={() => setColumnDialogOpen(true)}
                  disabled={!board.data}
                >
                  <Plus className="size-4" />
                  Column
                </Button>
              ) : null}
              <Button asChild variant="ghost" size="icon">
                <Link
                  href={`/dashboard/projects/${projectId}/settings`}
                  aria-label="Project settings"
                >
                  <Settings className="size-4" />
                </Link>
              </Button>
            </div>
          }
        />
        {archived ? (
          <p className="flex items-center gap-2 rounded-lg border border-[var(--app-border)] p-3 text-sm text-[var(--app-muted)]">
            <Archive className="size-4" />
            This project is archived. Restore it in project settings to make changes.
          </p>
        ) : null}
        {taskId && openTask.isError ? (
          <p role="alert" className="text-sm text-[var(--app-muted)]">
            That task could not be opened. It may have been deleted.
          </p>
        ) : null}
        {loading ? (
          <section className="flex gap-4 overflow-x-auto pb-4">
            {[0, 1, 2, 3].map((item) => (
              <Card key={item} className="min-h-[28rem] min-w-72 rounded-lg p-4">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="mt-5 h-24 w-full" />
                <Skeleton className="mt-3 h-24 w-full" />
              </Card>
            ))}
          </section>
        ) : failed ? (
          <ErrorState
            title="Unable to load the board"
            description="Please refresh and try again."
          />
        ) : board.data && activeColumns.length > 0 ? (
          <KanbanBoard
            boardId={board.data.id}
            columns={activeColumns}
            tasks={boardTasks.data}
            canEdit={canEdit}
            canManage={canManage}
            onCreateTask={setTaskColumnId}
            onOpenTask={(item) => showTask(item.id)}
            onRenameColumn={(columnId, name) => updateColumn.mutate({ columnId, input: { name } })}
            onArchiveColumn={(columnId) => deleteColumn.mutate(columnId)}
            onReorder={(changed) =>
              reorderTasks.mutate({
                boardId: board.data.id,
                columns: toReorderColumnsInput(changed),
              })
            }
          />
        ) : (
          <EmptyState
            icon={<KanbanSquare className="mx-auto size-8 text-[var(--app-accent)]" />}
            title="No columns"
            description="Add a column to start adding tasks."
          />
        )}
      </div>
      <CreateColumnDialog
        open={columnDialogOpen}
        boardId={board.data?.id ?? null}
        onClose={() => setColumnDialogOpen(false)}
      />
      <CreateTaskDialog
        open={Boolean(taskColumnId)}
        columnId={taskColumnId}
        workspaceId={project.data?.workspaceId}
        onClose={() => setTaskColumnId(null)}
      />
      <TaskDetailsDrawer task={task} canEdit={canEdit} onClose={closeTask} />
    </main>
  );
}
