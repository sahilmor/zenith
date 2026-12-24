import { cn } from '@/lib/utils';
import type { TaskPriority } from '../types';

const levels: Record<TaskPriority, { bars: number; colour: string }> = {
  low: { bars: 1, colour: 'bg-current' },
  medium: { bars: 2, colour: 'bg-accent' },
  high: { bars: 3, colour: 'bg-soon' },
  urgent: { bars: 4, colour: 'bg-danger' },
};

/** Four bars, filled up to the priority. The word next to it, or its label, says the same. */
export function PriorityMark({ priority }: Readonly<{ priority: TaskPriority }>) {
  const { bars, colour } = levels[priority];
  return (
    <span aria-hidden className="inline-flex h-3 items-end gap-0.5">
      {['h-1', 'h-1.5', 'h-2.5', 'h-3'].map((height, index) => (
        <span
          key={height}
          className={cn('w-[3px]', height, index < bars ? colour : 'bg-current opacity-25')}
        />
      ))}
    </span>
  );
}
