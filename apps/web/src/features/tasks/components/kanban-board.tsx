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
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { BoardColumn } from '@/features/boards/types';
import {
  findTaskLocation,
  flattenTasksByColumn,
  groupTasksByColumn,
  moveTaskInColumns,
  type TasksByColumn,
} from '../dnd/task-ordering';
import type { Task } from '../types';
import { TaskCard } from './task-card';

interface KanbanBoardProps {
  boardId: string;
  columns: BoardColumn[];
  tasks: Task[];
  canEdit: boolean;
  canManage: boolean;
  onCreateTask: (columnId: string) => void;
  onOpenTask: (task: Task) => void;
  onRenameColumn: (columnId: string, name: string) => void;
  onArchiveColumn: (columnId: string) => void;
  onReorder: (tasksByColumn: TasksByColumn) => void;
}

interface KanbanColumnProps {
  column: BoardColumn;
  tasks: Task[];
  canEdit: boolean;
  canManage: boolean;
  onCreateTask: (columnId: string) => void;
  onOpenTask: (task: Task) => void;
  onRenameColumn: (columnId: string, name: string) => void;
  onArchiveColumn: (columnId: string) => void;
}

function KanbanColumn({
  column,
  tasks,
  canEdit,
  canManage,
  onCreateTask,
  onOpenTask,
  onRenameColumn,
  onArchiveColumn,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', columnId: column.id },
    disabled: !canEdit,
  });

  // ponytail: goes by the column's name; add a "done" setting if teams rename it.
  const isDone = /^(done|completed?)$/i.test(column.name);

  return (
    <Card
      className="flex max-h-[calc(100vh-17rem)] min-h-[28rem] min-w-72 flex-col rounded-lg p-3"
      style={{ borderColor: column.color ?? undefined }}
    >
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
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
            className="w-full bg-transparent text-sm font-semibold text-[var(--app-text)] outline-none"
            aria-label={canManage ? `Rename ${column.name}` : column.name}
          />
          <p className="mt-1 text-xs text-slate-500">
            {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
            {column.limit ? ` / ${column.limit}` : ''}
          </p>
        </div>
        {canManage ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => {
              if (window.confirm(`Remove the column "${column.name}"?`)) onArchiveColumn(column.id);
            }}
            aria-label={`Remove column ${column.name}`}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>
      <SortableContext items={tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`mt-3 flex-1 space-y-3 overflow-y-auto rounded-lg border border-dashed p-2 transition ${
            isOver ? 'border-emerald-300/60 bg-emerald-300/5' : 'border-white/5 bg-black/10'
          }`}
        >
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              disabled={!canEdit}
              done={isDone}
              onOpen={onOpenTask}
            />
          ))}
          {tasks.length === 0 ? (
            <div className="grid min-h-28 place-items-center rounded-lg border border-white/5 text-xs text-slate-500">
              Empty
            </div>
          ) : null}
        </div>
      </SortableContext>
      {canEdit ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => onCreateTask(column.id)}
        >
          <Plus className="size-4" />
          Task
        </Button>
      ) : null}
    </Card>
  );
}

export function KanbanBoard({
  boardId,
  columns,
  tasks,
  canEdit,
  canManage,
  onCreateTask,
  onOpenTask,
  onRenameColumn,
  onArchiveColumn,
  onReorder,
}: KanbanBoardProps) {
  const activeColumns = useMemo(() => columns.filter((column) => !column.archived), [columns]);
  const [tasksByColumn, setTasksByColumn] = useState<TasksByColumn>(() =>
    groupTasksByColumn(activeColumns, tasks),
  );
  const [activeTask, setActiveTask] = useState<Task | null>(null);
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
      <section className="flex gap-4 overflow-x-auto pb-4" aria-label="Kanban board">
        {activeColumns.map((column) => (
          <KanbanColumn
            key={column.id}
            column={column}
            tasks={tasksByColumn[column.id] ?? []}
            canEdit={canEdit}
            canManage={canManage}
            onCreateTask={onCreateTask}
            onOpenTask={onOpenTask}
            onRenameColumn={onRenameColumn}
            onArchiveColumn={onArchiveColumn}
          />
        ))}
      </section>
      <DragOverlay>
        {activeTask ? (
          <div className="w-72">
            <TaskCard task={activeTask} onOpen={onOpenTask} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
