'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { isTyping, NEW_TASK_EVENT } from '@/components/layout/command-menu';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ArchiveIcon, GearIcon, PlusIcon, WifiSlashIcon } from '@/components/ui/icons';
import {
  useColumns,
  useDeleteColumn,
  useProjectBoard,
  useUpdateColumn,
} from '@/features/boards/api/board-hooks';
import { CreateColumnDialog } from '@/features/boards/components/create-column-dialog';
import { useProject, useProjectPeople } from '@/features/projects/api/project-hooks';
import { usePresence, useRealtimeRoom } from '@/features/realtime/hooks';
import { useRealtimeContext } from '@/features/realtime/realtime-provider';
import { useBoardTasks, useReorderTasks, useTask } from '@/features/tasks/api/task-hooks';
import { filterTasks, isFiltering, noFilter } from '@/features/tasks/board-filter';
import { BoardFilters } from '@/features/tasks/components/board-filters';
import { CreateTaskDialog } from '@/features/tasks/components/create-task-dialog';
import { KanbanBoard } from '@/features/tasks/components/kanban-board';
import { cardKey } from '@/features/tasks/components/task-card';
import { TaskDetailsDrawer } from '@/features/tasks/components/task-details-drawer';
import {
  groupTasksByColumn,
  moveTaskInColumns,
  toReorderColumnsInput,
} from '@/features/tasks/dnd/task-ordering';
import { localToday } from '@/features/tasks/due-date';
import type { Task } from '@/features/tasks/types';
import { useWorkspaceRole, useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { ApiError } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

// The open card lives in the address, as ?card=WEB-14 or ?taskId=, so links and Back both work.
const showTask = (query: string) =>
  window.history.pushState(null, '', `${window.location.pathname}${query}`);
const closeTask = () => showTask('');

/** True once the live connection has been down for a few seconds. */
function useConnectionLost() {
  const { socket, connected } = useRealtimeContext();
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!socket || connected) return setLost(false);
    const timer = window.setTimeout(() => setLost(true), 3000);
    return () => window.clearTimeout(timer);
  }, [socket, connected]);
  return { lost, retry: () => socket?.connect() };
}

export default function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const cardNumber = Number(searchParams.get('card')?.split('-').pop());
  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [taskColumnId, setTaskColumnId] = useState<string | null>(null);
  const setLastProjectId = useWorkspaceStore((state) => state.setLastProjectId);
  // Brings the project, columns and cards along, so the hooks for those start with an answer.
  const board = useProjectBoard(projectId);
  const project = useProject(projectId, board.isFetched);
  const workspace = useWorkspaces().data?.find((item) => item.id === project.data?.workspaceId);
  const role = useWorkspaceRole(project.data?.workspaceId);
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
  const taskId =
    searchParams.get('taskId') ??
    (cardNumber ? boardTasks.data.find((item) => item.number === cardNumber)?.id : null) ??
    null;
  const openTask = useTask(taskId);
  const task = openTask.data ?? boardTasks.data.find((item) => item.id === taskId) ?? null;
  useRealtimeRoom('board', board.data?.id);
  const here = usePresence('board', board.data?.id)?.users ?? [];
  const connection = useConnectionLost();
  const me = useAuthStore((state) => state.user?.id);
  const people = useProjectPeople(board.isFetched ? projectId : null);
  const [filter, setFilter] = useState(noFilter);
  const filtering = isFiltering(filter);
  const shownTasks = useMemo(
    () =>
      filtering
        ? filterTasks(
            boardTasks.data,
            filter,
            me,
            localToday(),
            new Set(activeColumns.filter((column) => column.done).map((column) => column.id)),
          )
        : boardTasks.data,
    [activeColumns, boardTasks.data, filter, filtering, me],
  );
  const labels = useMemo(
    () => [...new Set(boardTasks.data.flatMap((item) => item.labels))].sort(),
    [boardTasks.data],
  );

  useEffect(() => {
    if (board.data) setLastProjectId(projectId);
  }, [board.data, projectId, setLastProjectId]);

  const archived = project.data?.status === 'archived';
  const canManage = !archived && ['owner', 'admin', 'manager'].includes(role ?? '');
  const canEdit = !archived && Boolean(role) && role !== 'guest';
  const loading = project.isLoading || board.isLoading || columns.isLoading || boardTasks.isLoading;
  const failed = project.isError || board.isError || columns.isError || boardTasks.isError;
  const firstColumnId = activeColumns[0]?.id ?? null;
  const empty = !loading && !failed && activeColumns.length > 0 && boardTasks.data.length === 0;

  // N, or New task in the search menu, opens a new card in the first column.
  useEffect(() => {
    if (!canEdit || !firstColumnId) return undefined;
    const open = () => setTaskColumnId(firstColumnId);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'n' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      open();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(NEW_TASK_EVENT, open);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(NEW_TASK_EVENT, open);
    };
  }, [canEdit, firstColumnId]);

  // Moves a card to the end of another column, as picked in the card's Status.
  const moveTask = (item: Task, columnId: string) => {
    if (!board.data || item.columnId === columnId) return;
    const grouped = groupTasksByColumn(activeColumns, boardTasks.data);
    const next = moveTaskInColumns(grouped, item.id, columnId, grouped[columnId]?.length ?? 0);
    reorderTasks.mutate({
      boardId: board.data.id,
      columns: toReorderColumnsInput({
        [item.columnId]: next[item.columnId] ?? [],
        [columnId]: next[columnId] ?? [],
      }),
    });
  };

  // Deleted, or not for a team they are in (any more). Nothing of what was open stays on the screen.
  if (
    [board.error, project.error].some((error) => error instanceof ApiError && error.status === 404)
  )
    return (
      <main>
        <PageHeader
          title="Project"
          actions={
            <Button asChild variant="outline">
              <Link href="/dashboard/projects">All projects</Link>
            </Button>
          }
        />
        <div className="px-4 pt-5 md:px-7">
          <ErrorState
            title="You can't open this project"
            description="It was deleted, or it is only for teams you are not in. An owner or admin can add you."
          />
        </div>
      </main>
    );

  return (
    <main className="flex min-h-full flex-col">
      {connection.lost ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3.5 bg-ink px-4 py-3 text-bg md:px-7"
        >
          <WifiSlashIcon className="size-5 shrink-0" />
          <p className="min-w-60 flex-1 text-[15px]">
            <b className="font-semibold">Connection lost.</b> Teammates&apos; changes won&apos;t
            show until it&apos;s back. Zenith keeps trying every few seconds.
          </p>
          <button
            type="button"
            onClick={connection.retry}
            className="cursor-pointer bg-surface px-3.5 py-2 font-semibold text-ink"
          >
            Try now
          </button>
        </div>
      ) : null}
      <PageHeader
        crumb={`${workspace?.name ?? 'Workspace'} / Projects / ${project.data?.key ?? ''}`}
        title={project.data?.name ?? 'Board'}
        description={project.data?.description}
        lead={
          here.length > 1 ? (
            <span className="mr-1.5 flex items-center gap-1.5 text-xs font-medium">
              {here.length} here now
              <span className="flex -space-x-1">
                {here.slice(0, 3).map((user) => (
                  <Avatar
                    key={user.userId}
                    name={user.name}
                    src={user.avatar}
                    className="size-7 text-[10px] ring-2 ring-bg"
                  />
                ))}
              </span>
            </span>
          ) : null
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/dashboard/projects/${projectId}/archived`} aria-label="Archived cards">
                <ArchiveIcon className="size-4 sm:hidden" />
                <span className="hidden sm:inline">Archived</span>
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/dashboard/projects/${projectId}/settings`} aria-label="Settings">
                <GearIcon className="size-4 sm:hidden" />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            </Button>
            {canEdit && firstColumnId ? (
              <Button
                onClick={() => setTaskColumnId(firstColumnId)}
                aria-keyshortcuts="N"
                aria-label="New task"
              >
                <PlusIcon weight="bold" className="size-4" />
                <span className="hidden sm:inline">New task</span>
              </Button>
            ) : null}
          </>
        }
      />
      {archived ? (
        <p className="mx-4 mt-4 border-2 border-ink bg-surface p-3 text-[15px] md:mx-7">
          This project is archived. Restore it in{' '}
          <Link
            href={`/dashboard/projects/${projectId}/settings`}
            className="font-semibold underline"
          >
            Settings
          </Link>{' '}
          to make changes.
        </p>
      ) : null}
      {taskId && openTask.isError ? (
        <p role="alert" className="mx-4 mt-4 text-sm text-muted md:mx-7">
          That card could not be opened. It may have been deleted.
        </p>
      ) : null}
      {empty && canEdit ? (
        <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-6 border-2 border-ink bg-surface px-5 py-4 md:mx-7">
          <div>
            <p className="mb-1 text-xl font-extrabold tracking-[-0.02em]">Your board is ready.</p>
            <p className="text-[15px] text-muted">
              Add the first card, or invite people to work on it with you.
            </p>
          </div>
          <div className="flex gap-2.5">
            <Button onClick={() => setTaskColumnId(firstColumnId)}>Add a card</Button>
            {role === 'owner' || role === 'admin' ? (
              <Button asChild variant="outline">
                <Link href="/dashboard/workspace/members?invite=1">Invite people</Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {!loading && !failed && boardTasks.data.length > 0 ? (
        <BoardFilters
          filter={filter}
          onChange={setFilter}
          members={people}
          labels={labels}
          shown={shownTasks.length}
          total={boardTasks.data.length}
        />
      ) : null}
      {loading ? (
        <div aria-busy="true" className="flex gap-5 overflow-hidden px-4 pt-5 md:px-7">
          <span className="sr-only">Loading the board</span>
          {[3, 2, 1, 2].map((cards, index) => (
            <div key={index} className="w-full shrink-0 md:w-[272px]">
              <div className="mb-3.5 flex justify-between border-t-[3px] border-soft pt-2">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-9 w-7" />
              </div>
              {Array.from({ length: cards }, (_, card) => (
                <div key={card} className="mb-2.5 space-y-2.5 border border-soft bg-surface p-3">
                  <Skeleton className="h-3.5 w-11" />
                  <Skeleton className="h-4 w-[90%]" />
                  <Skeleton className="h-4 w-3/5" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : failed ? (
        <div className="px-4 pt-5 md:px-7">
          <ErrorState
            title="Unable to load the board"
            description="Please refresh and try again."
          />
        </div>
      ) : board.data ? (
        <KanbanBoard
          boardId={board.data.id}
          projectKey={project.data?.key}
          columns={activeColumns}
          tasks={shownTasks}
          canEdit={canEdit}
          canDrag={canEdit && !filtering}
          canManage={canManage}
          selectedTaskId={task?.id}
          onCreateTask={setTaskColumnId}
          onOpenTask={(item) => {
            const key = cardKey(project.data?.key, item.number);
            showTask(key ? `?card=${key}` : `?taskId=${item.id}`);
          }}
          onRenameColumn={(columnId, name) => updateColumn.mutate({ columnId, input: { name } })}
          onSetColumnDone={(columnId, done) => updateColumn.mutate({ columnId, input: { done } })}
          onArchiveColumn={(columnId) => deleteColumn.mutate(columnId)}
          onAddColumn={() => setColumnDialogOpen(true)}
          onMoveTask={canEdit ? moveTask : undefined}
          onReorder={(changed) =>
            reorderTasks.mutate({
              boardId: board.data.id,
              columns: toReorderColumnsInput(changed),
            })
          }
        />
      ) : null}
      <CreateColumnDialog
        open={columnDialogOpen}
        boardId={board.data?.id ?? null}
        onClose={() => setColumnDialogOpen(false)}
      />
      <CreateTaskDialog
        open={Boolean(taskColumnId)}
        columnId={taskColumnId}
        columns={activeColumns}
        projectId={projectId}
        onClose={() => setTaskColumnId(null)}
      />
      <TaskDetailsDrawer
        task={task}
        canEdit={canEdit}
        columns={activeColumns}
        projectKey={project.data?.key}
        onMove={moveTask}
        onClose={closeTask}
      />
    </main>
  );
}
