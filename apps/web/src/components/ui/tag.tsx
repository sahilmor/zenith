import type { ReactNode } from 'react';
import { toneFor } from '@/lib/tone';
import { cn } from '@/lib/utils';

const tones = {
  chip: 'bg-chip text-ink',
  outline: 'border border-ink',
};

const base = 'inline-block max-w-full truncate px-1.5 py-px align-bottom text-[11px] font-semibold';

export function Tag({
  children,
  tone,
}: Readonly<{ children: ReactNode; tone: keyof typeof tones }>) {
  return <span className={cn(base, tones[tone])}>{children}</span>;
}

/** A card's label, in the colour that goes with its name. */
export function LabelTag({ name }: Readonly<{ name: string }>) {
  return <span className={cn(base, toneFor(name).tint)}>{name}</span>;
}
