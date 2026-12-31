import { describe, expect, it } from 'vitest';
import { dropTarget } from './drop-target';

type Args = Parameters<typeof dropTarget>[0];

const rect = (left: number, top: number, height: number, width = 272) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});
const column = (id: string) => ({ id, data: { current: { type: 'column', columnId: id } } });
const card = (id: string, columnId: string) => ({
  id,
  data: { current: { type: 'task', task: { id, columnId } } },
});

// Todo is scrolled down to its cards 8 and 9. The two cards of Doing, and Empty, are out of sight.
const rects = new Map([
  ['todo', rect(0, -800, 1600)],
  ['doing', rect(292, -800, 1600)],
  ['empty', rect(584, -800, 1600)],
  ['hidden', rect(0, 0, 0, 0)],
  ['todo-8', rect(0, 400, 104)],
  ['todo-9', rect(0, 514, 104)],
  ['doing-1', rect(292, -740, 104)],
  ['doing-2', rect(292, -626, 104)],
]);
const droppableContainers = [
  ...['todo', 'doing', 'empty', 'hidden'].map(column),
  ...['todo-8', 'todo-9'].map((id) => card(id, 'todo')),
  ...['doing-1', 'doing-2'].map((id) => card(id, 'doing')),
];
const over = (left: number, top: number) =>
  dropTarget({
    active: card('todo-9', 'todo'),
    collisionRect: rect(left, top, 104),
    droppableRects: rects,
    droppableContainers,
    pointerCoordinates: null,
  } as unknown as Args)[0]?.id;

describe('dropTarget', () => {
  it('takes an empty column, however far down', () => {
    expect(over(584, 500)).toBe('empty');
  });

  it('takes the end of a column below its last card', () => {
    expect(over(292, 500)).toBe('doing');
  });

  it('takes the closest card where there are cards', () => {
    expect(over(300, -730)).toBe('doing-1');
    expect(over(5, 410)).toBe('todo-8');
  });

  it('takes the column that most of the card is over', () => {
    expect(over(292 + 130, 500)).toBe('doing');
    expect(over(292 + 160, 500)).toBe('empty');
  });

  it('keeps a card at the end of its own column when it is dropped below it', () => {
    expect(over(0, 900)).toBe('todo-9');
  });

  it('never picks a column that a phone does not show', () => {
    expect(over(-120, 500)).toBe('todo-9');
  });
});
