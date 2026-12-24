import { cn } from '@/lib/utils';
import { formatDueDate, isDueToday, isOverdue } from '../due-date';
import type { Task } from '../types';

/** When a card is due. Orange on the day itself and red after it, unless it is done. */
export function DueTag({
  task,
  done = false,
}: Readonly<{ task: Pick<Task, 'dueDate' | 'status'>; done?: boolean }>) {
  if (!task.dueDate) return null;
  const late = !done && isOverdue(task);
  const today = !done && !late && isDueToday(task);
  return (
    <span
      className={cn(
        'whitespace-nowrap',
        (today || late) && 'px-1.5 py-px font-extrabold',
        today && 'bg-soon text-[#0a0a0a]',
        late && 'bg-danger text-bg',
      )}
    >
      {late ? 'Late, ' : ''}
      {today ? 'Today' : formatDueDate(task.dueDate)}
    </span>
  );
}
