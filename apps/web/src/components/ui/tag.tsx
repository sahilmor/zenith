import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const tones = {
  ink: 'bg-ink text-bg',
  accent: 'bg-accent text-accent-ink',
  chip: 'bg-chip text-ink',
  outline: 'border border-ink',
};

export function Tag({
  children,
  tone = 'ink',
}: Readonly<{ children: ReactNode; tone?: keyof typeof tones }>) {
  return (
    <span className={cn('inline-block px-1.5 py-px text-[11px] font-semibold', tones[tone])}>
      {children}
    </span>
  );
}
