import type { MouseEvent } from 'react';
import { cn } from '@/lib/utils';

interface SegmentedProps<T extends string> {
  label: string;
  /** `on` is how the option looks when picked, if not black. */
  options: readonly { value: T; label: string; on?: string }[];
  value: T;
  onChange: (value: T, event: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean | undefined;
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap border-2 border-ink"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          aria-pressed={option.value === value}
          onClick={(event) => onChange(option.value, event)}
          className={cn(
            'cursor-pointer px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed',
            option.value === value ? (option.on ?? 'bg-ink text-bg') : 'hover:bg-bg',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
