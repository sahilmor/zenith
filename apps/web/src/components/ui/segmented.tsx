import { cn } from '@/lib/utils';

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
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
          onClick={() => onChange(option.value)}
          className={cn(
            'cursor-pointer px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed',
            option.value === value ? 'bg-ink text-bg' : 'hover:bg-bg',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
