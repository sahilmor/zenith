import type { ComponentProps, ReactNode } from 'react';
import { CheckIcon } from '@/components/ui/icons';

export function Checkbox(props: Readonly<Omit<ComponentProps<'input'>, 'type' | 'className'>>) {
  return (
    <span className="relative grid shrink-0 place-items-center">
      <input
        {...props}
        type="checkbox"
        className="peer size-5 cursor-[inherit] appearance-none border-2 border-ink bg-surface checked:border-accent checked:bg-accent disabled:opacity-50"
      />
      <CheckIcon
        weight="bold"
        className="pointer-events-none absolute hidden size-3 text-accent-ink peer-checked:block"
      />
    </span>
  );
}

interface CheckListProps {
  label: string;
  hint?: string;
  options: readonly { value: string; label: string; lead?: ReactNode; detail?: string }[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

/** Pick any number of things from a list. */
export function CheckList({ label, hint, options, value, onChange, disabled }: CheckListProps) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-1.5 text-[13px] font-semibold">{label}</legend>
      <div className="app-scrollbar max-h-60 overflow-y-auto border-2 border-soft bg-surface">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-3 border-b border-soft px-3 py-2 last:border-b-0 has-disabled:cursor-default"
          >
            <Checkbox
              checked={value.includes(option.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, option.value]
                    : value.filter((item) => item !== option.value),
                )
              }
            />
            {option.lead}
            <span className="min-w-0 truncate text-[15px] font-semibold">{option.label}</span>
            {option.detail ? (
              <span className="ml-auto min-w-0 truncate pl-3 text-sm text-muted">
                {option.detail}
              </span>
            ) : null}
          </label>
        ))}
      </div>
      {hint ? <p className="mt-1.5 text-[13px] text-muted">{hint}</p> : null}
    </fieldset>
  );
}
