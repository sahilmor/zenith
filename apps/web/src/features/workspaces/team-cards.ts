import type { TaskPriority } from '@pm/types';
import type { TeamCard } from './types';

/** Stands for the cards nobody is on yet. */
export const NOBODY = 'nobody';

const urgency: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** What needs doing first: by due date, and then by priority. Cards without a date come last. */
export const byUrgency = (first: TeamCard, second: TeamCard): number =>
  (first.dueDate ?? '9999').localeCompare(second.dueDate ?? '9999') ||
  urgency[first.priority] - urgency[second.priority];

/** One person's cards, those of nobody, or all of them. Someone on a shared card has it too. */
export const cardsOf = (cards: readonly TeamCard[], person: string | null): TeamCard[] =>
  cards.filter((card) =>
    person === null
      ? true
      : person === NOBODY
        ? card.assigneeIds.length === 0
        : card.assigneeIds.includes(person),
  );
