'use client';

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useEffect, useMemo, useState } from 'react';
import { ArchiveIcon, CheckIcon, PlusIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import type { BoardColumn } from '@/features/boards/types';
import {
  findTaskLocation,
  flattenTasksByColumn,
  groupTasksByColumn,
  moveTaskInColumns,
  type TasksByColumn,
} from '../dnd/task-ordering';
import { useCreateTask } from '../api/task-hooks';
import { emptyTaskDraft, toTaskInput } from '../task-draft';
import type { Task } from '../types';
import { TaskCard } from './task-card';

/** Type a title and press Enter: the card is made at the bottom of the column, no dialog. */
function QuickAdd({ column, onMore }: Readonly<{ column: BoardColumn; onMore: () => void }>) {
  const [title, setTitle] = useState('');
  const createTask = useCreateTask(column.id);
  const add = () => {
    const typed = title.trim();
    if (typed.length < 2) return;
    setTitle('');
    createTask.mutate(toTaskInput({ ...emptyTaskDraft, title: typed }), {
      onError: () => setTitle(typed),
    });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
      className="mt-0.5 flex items-center border-2 border-ink bg-surface focus-within:border-accent"
    >
      <PlusIcon weight="bold" aria-hidden className="ml-3 size-3.5 shrink-0" />
      <input
        value={title}
        maxLength={180}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setTitle('');
        }}
        aria-label={`Add a card to ${column.name}`}
        placeholder="Add a card"
        className="min-w-0 flex-1 bg-transparent px-2 py-2.5 font-semibold outline-none placeholder:text-ink"
      />
      {title.trim().length >= 2 ? (
        <button type="submit" className="cursor-pointer px-3 py-2.5 text-sm font-semibold">
          Add
        </button>
      ) : (
        <button
          type="button"
          onClick={onMore}
          className="cursor-pointer px-3 py-2.5 text-sm font-medium text-muted hover:text-ink"
        >
          Details
        </button>
      )}
    </form>
  );
}

interface KanbanBoardProps {
  boardId: string;
  projectKey?: string | undefined;
  columns: BoardColumn[];
  tasks: Task[];
  canEdit: boolean;
  /** Off while some cards are hidden, so a drag never saves an order missing them. */
  canDrag?: boolean | undefined;
  canManage: boolean;
  selectedTaskId?: string | null | undefined;
  onCreateTask: (columnId: string) => void;
  onOpenTask: (task: Task) => void;
  onRenameColumn: (columnId: string, name: string) => void;
  onSetColumnDone: (columnId: string, done: boolean) => void;
  onArchiveColumn: (columnId: string) => void;
  onAddColumn?: () => void;
  onReorder: (tasksByColumn: TasksByColumn) => void;
  onMoveTask?: ((task: Task, columnId: string) => void) | undefined;
}

interface KanbanColumnProps {
  column: BoardColumn;
  projectKey: string | undefined;
  tasks: Task[];
  canEdit: boolean;
  canDrag: boolean;
  canManage: boolean;
  shownOnPhone: boolean;
  selectedTaskId?: string | null | undefined;
  onCreateTask: (columnId: string) => void;
  onOpenTask: (task: Task) => void;
  onRenameColumn: (columnId: string, name: string) => void;
  onSetColumnDone: (columnId: string, done: boolean) => void;
  onArchiveColumn: (columnId: string) => void;
  moveTo: Parameters<typeof TaskCard>[0]['moveTo'];
}

function KanbanColumn({
  column,
  projectKey,
  tasks,
  canEdit,
  canDrag,
  canManage,
  shownOnPhone,
  selectedTaskId,
  onCreateTask,
  onOpenTask,
  onRenameColumn,
  onSetColumnDone,
  onArchiveColumn,
  moveTo,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', columnId: column.id },
    disabled: !canDrag,
  });

  const over = Boolean(column.limit && tasks.length > column.limit);

  return (
    <section
      aria-label={column.name}
      className={cn(
        // As tall as its cards. Stretched to the board, a long list would run under Add a card.
        'w-full shrink-0 flex-col self-start md:flex md:w-[272px]',
        shownOnPhone ? 'flex' : 'hidden',
      )}
    >
      <div
        className={cn(
          'mb-3.5 flex items-start justify-between gap-3 border-t-[3px] pt-1.5',
          over ? 'border-danger' : 'border-ink',
        )}
      >
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-1">
            <input
              // Remounts when the name changes elsewhere; saved once, on Enter or on leaving the field.
              key={column.name}
              defaultValue={column.name}
              readOnly={!canManage}
              maxLength={80}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name === column.name) return;
                if (name.length < 2) event.target.value = column.name;
                else onRenameColumn(column.id, name);
              }}
              className="w-full min-w-0 bg-transparent text-sm font-semibold read-only:cursor-default"
              aria-label={canManage ? `Rename ${column.name}` : column.name}
            />
            {canManage || column.done ? (
              <button
                type="button"
                disabled={!canManage}
                aria-pressed={column.done}
                aria-label={`Cards in ${column.name} are done`}
                title={column.done ? 'Cards here are done' : 'Mark cards here as done'}
                onClick={() => onSetColumnDone(column.id, !column.done)}
                className={cn(
                  'grid size-4 shrink-0 place-items-center border-[1.5px] not-disabled:cursor-pointer',
                  column.done ? 'border-ink bg-ink text-bg' : 'border-muted hover:border-ink',
                )}
              >
                {column.done ? <CheckIcon weight="bold" className="size-2.5" /> : null}
              </button>
            ) : null}
            {canManage ? (
              <button
                type="button"
                className="cursor-pointer p-1 text-muted hover:text-ink"
                onClick={() => {
                  if (window.confirm(`Archive the column "${column.name}"?`))
                    onArchiveColumn(column.id);
                }}
                aria-label={`Archive column ${column.name}`}
              >
                <ArchiveIcon className="size-4" />
              </button>
            ) : null}
          </span>
          {column.limit ? (
            <span
              className={cn(
                'mt-0.5 block text-[11px] font-medium',
                over ? 'text-danger' : 'text-muted',
              )}
            >
              {over ? `Over the limit of ${column.limit}` : `Limit ${column.limit}`}
            </span>
          ) : null}
        </div>
        <span
          className={cn(
            'text-[44px] font-extrabold leading-[0.85] tracking-[-0.05em]',
            over && 'text-danger',
          )}
        >
          {tasks.length}
        </span>
      </div>
      <SortableContext items={tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn(
            'flex min-h-24 flex-col gap-2.5 pb-2',
            isOver && 'outline-2 outline-offset-4 outline-accent outline-dashed',
          )}
        >
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              projectKey={projectKey}
              moveTo={moveTo}
              disabled={!canDrag}
              done={column.done}
              selected={task.id === selectedTaskId}
              onOpen={onOpenTask}
            />
          ))}
          {tasks.length === 0 ? (
            <div className="border border-dashed border-ink px-3 py-4.5 text-muted">
              No cards yet.
            </div>
          ) : null}
        </div>
      </SortableContext>
      {canEdit ? <QuickAdd column={column} onMore={() => onCreateTask(column.id)} /> : null}
    </section>
  );
}

export function KanbanBoard({
  boardId,
  projectKey,
  columns,
  tasks,
  canEdit,
  canDrag = canEdit,
  canManage,
  selectedTaskId,
  onCreateTask,
  onOpenTask,
  onRenameColumn,
  onSetColumnDone,
  onArchiveColumn,
  onAddColumn,
  onReorder,
  onMoveTask,
}: KanbanBoardProps) {
  const activeColumns = useMemo(() => columns.filter((column) => !column.archived), [columns]);
  const [tasksByColumn, setTasksByColumn] = useState<TasksByColumn>(() =>
    groupTasksByColumn(activeColumns, tasks),
  );
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  // Phones show one column at a time, picked from tabs.
  const [phoneColumnId, setPhoneColumnId] = useState<string | null>(null);
  const shownId = activeColumns.some((column) => column.id === phoneColumnId)
    ? phoneColumnId
    : (activeColumns[0]?.id ?? null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    setTasksByColumn(groupTasksByColumn(activeColumns, tasks));
  }, [activeColumns, tasks]);

  const findDestination = (overId: string) => {
    if (tasksByColumn[overId]) {
      return { columnId: overId, index: tasksByColumn[overId]?.length ?? 0 };
    }
    const location = findTaskLocation(tasksByColumn, overId);
    return location ? { columnId: location.columnId, index: location.index } : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const task = flattenTasksByColumn(tasksByColumn).find((item) => item.id === event.active.id);
    setActiveTask(task ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    const destination = findDestination(overId);
    if (!destination) return;
    const next = moveTaskInColumns(
      tasksByColumn,
      activeId,
      destination.columnId,
      destination.index,
    );
    if (next === tasksByColumn) return;
    setTasksByColumn(next);
    // Only the columns this move touched, so a teammate's move elsewhere is not undone.
    const from = findTaskLocation(tasksByColumn, activeId)?.columnId ?? destination.columnId;
    onReorder({
      [from]: next[from] ?? [],
      [destination.columnId]: next[destination.columnId] ?? [],
    });
  };

  return (
    <DndContext
      id={`board-${boardId}`}
      sensors={sensors}
      collisionDetection={closestCorners}
      autoScroll
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <nav
        aria-label="Columns"
        className="app-scrollbar flex gap-5 overflow-x-auto border-b border-ink px-4 md:hidden"
      >
        {activeColumns.map((column) => (
          <button
            key={column.id}
            type="button"
            aria-pressed={column.id === shownId}
            onClick={() => setPhoneColumnId(column.id)}
            className={cn(
              'shrink-0 cursor-pointer py-2.5 text-[15px] font-semibold',
              column.id === shownId ? 'border-b-[3px] border-accent' : 'text-muted',
            )}
          >
            {column.name} {tasksByColumn[column.id]?.length ?? 0}
          </button>
        ))}
      </nav>
      <section
        className="app-scrollbar flex flex-1 gap-5 overflow-x-auto px-4 pb-6 pt-5 md:px-7"
        aria-label="Board"
      >
        {activeColumns.map((column) => (
          <KanbanColumn
            key={column.id}
            column={column}
            projectKey={projectKey}
            tasks={tasksByColumn[column.id] ?? []}
            canEdit={canEdit}
            canDrag={canDrag}
            canManage={canManage}
            shownOnPhone={column.id === shownId}
            selectedTaskId={selectedTaskId}
            onCreateTask={onCreateTask}
            onOpenTask={onOpenTask}
            onRenameColumn={onRenameColumn}
            onSetColumnDone={onSetColumnDone}
            onArchiveColumn={onArchiveColumn}
            moveTo={onMoveTask ? { columns: activeColumns, onMove: onMoveTask } : undefined}
          />
        ))}
        {canManage && onAddColumn ? (
          <button
            type="button"
            onClick={onAddColumn}
            className="hidden h-fit shrink-0 cursor-pointer items-center gap-2 border-t-[3px] border-soft pt-2 font-semibold text-muted hover:border-ink hover:text-ink md:flex md:w-[200px]"
          >
            <PlusIcon weight="bold" className="size-3.5" />
            Add column
          </button>
        ) : null}
      </section>
      <DragOverlay>
        {activeTask ? (
          <div className="w-[272px]">
            <TaskCard task={activeTask} projectKey={projectKey} onOpen={onOpenTask} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
