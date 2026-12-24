import { expect, it } from 'vitest';
import { byUrgency, cardsOf, NOBODY } from './team-cards';
import type { TeamCard } from './types';

const card = (title: string, more: Partial<TeamCard> = {}): TeamCard => ({
  id: title,
  projectId: 'project',
  number: 1,
  title,
  priority: 'medium',
  status: 'open',
  assigneeIds: [],
  dueDate: null,
  columnName: 'Todo',
  ...more,
});

it('puts what is due first on top, then what matters most', () => {
  const cards = [
    card('some day'),
    card('some day, urgent', { priority: 'urgent' }),
    card('friday', { dueDate: '2026-12-25T12:00:00.000Z', priority: 'low' }),
    card('monday', { dueDate: '2026-12-21T12:00:00.000Z' }),
    card('friday, high', { dueDate: '2026-12-25T12:00:00.000Z', priority: 'high' }),
  ];
  expect(cards.sort(byUrgency).map((item) => item.title)).toEqual([
    'monday',
    'friday, high',
    'friday',
    'some day, urgent',
    'some day',
  ]);
});

it('finds the cards of one person, of nobody, and of everyone', () => {
  const cards = [card('hers', { assigneeIds: ['ada', 'bo'] }), card('free')];
  const titles = (person: string | null) => cardsOf(cards, person).map((item) => item.title);
  expect(titles('bo')).toEqual(['hers']);
  expect(titles(NOBODY)).toEqual(['free']);
  expect(titles(null)).toEqual(['hers', 'free']);
  expect(titles('cy')).toEqual([]);
});
