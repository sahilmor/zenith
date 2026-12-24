import { addDays, localToday, toDateInput } from './due-date';
import type { OpenCard, TaskPriority } from './types';

/** Stands for the cards nobody is on yet. */
export const NOBODY = 'nobody';

const urgency: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** What needs doing first: by due date, and then by priority. Cards without a date come last. */
export const byUrgency = (first: OpenCard, second: OpenCard): number =>
  (first.dueDate ?? '9999').localeCompare(second.dueDate ?? '9999') ||
  urgency[first.priority] - urgency[second.priority];

/** One person's cards, those of nobody, or all of them. Someone on a shared card has it too. */
export const cardsOf = (cards: readonly OpenCard[], person: string | null): OpenCard[] =>
  cards.filter((card) =>
    person === null
      ? true
      : person === NOBODY
        ? card.assigneeIds.length === 0
        : card.assigneeIds.includes(person),
  );

/** The cards under when they are due, with the late ones first. Leaves out what has no cards. */
export const groupByDue = (cards: readonly OpenCard[], today = localToday()) => {
  const week = addDays(today, 6);
  const titleOf = ({ dueDate }: OpenCard) => {
    const due = toDateInput(dueDate);
    if (!due) return 'No date';
    if (due < today) return 'Late';
    if (due === today) return 'Today';
    return due <= week ? 'Next 7 days' : 'Later';
  };
  const sorted = [...cards].sort(byUrgency);
  return ['Late', 'Today', 'Next 7 days', 'Later', 'No date']
    .map((title) => ({ title, cards: sorted.filter((card) => titleOf(card) === title) }))
    .filter((group) => group.cards.length > 0);
};
