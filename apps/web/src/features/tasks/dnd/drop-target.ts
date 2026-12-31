import { closestCorners, type CollisionDetection } from '@dnd-kit/core';

/**
 * Where a dragged card would land: in the column it is over, however far down, on the closest card
 * there. Below the last card of another column, or in an empty one, it is the column itself: the end.
 */
export const dropTarget: CollisionDetection = (args) => {
  const { active, collisionRect, droppableContainers, droppableRects } = args;
  const middle = collisionRect.left + collisionRect.width / 2;
  const away = (id: string | number) => {
    const rect = droppableRects.get(id);
    // Columns that a phone does not show have no width.
    return rect?.width ? Math.abs(rect.left + rect.width / 2 - middle) : Infinity;
  };
  const [column] = droppableContainers
    .filter((item) => item.data.current?.type === 'column' && away(item.id) < Infinity)
    .sort((first, second) => away(first.id) - away(second.id));
  if (!column) return [];

  const cards = droppableContainers.filter(
    (item) => item.data.current?.task?.columnId === column.id,
  );
  const center = collisionRect.top + collisionRect.height / 2;
  const belowAll = cards.every((card) => (droppableRects.get(card.id)?.bottom ?? 0) < center);
  const fromHere = active.data.current?.task?.columnId === column.id;
  return belowAll && !fromHere
    ? [{ id: column.id }]
    : closestCorners({ ...args, droppableContainers: cards });
};
