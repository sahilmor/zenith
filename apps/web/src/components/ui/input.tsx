import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

export const controlClass =
  'w-full min-w-0 border-2 border-soft bg-surface px-3 py-2 text-[15px] text-ink outline-none placeholder:text-muted focus:border-accent aria-[invalid=true]:border-danger disabled:border-soft disabled:bg-bg disabled:text-muted';

// The sign-in pages use a bigger field with only an ink underline.
const lineClass =
  'w-full min-w-0 border-0 border-b-2 border-ink bg-transparent px-0 pb-2 pt-1 text-xl text-ink outline-none placeholder:text-muted focus:border-accent aria-[invalid=true]:border-danger';

interface FieldProps {
  label?: string | undefined;
  hint?: ReactNode;
  error?: string | undefined;
  htmlFor?: string | undefined;
  children: ReactNode;
}

export function Field({ label, hint, error, htmlFor, children }: FieldProps) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5" htmlFor={htmlFor}>
      {label ? <span className="text-[13px] font-semibold">{label}</span> : null}
      {children}
      {error ? (
        <span className="text-[13px] font-semibold text-danger">{error}</span>
      ) : hint ? (
        <span className="text-[13px] text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: ReactNode;
  error?: string | undefined;
  line?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, hint, error, line, id, ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <Field label={label} hint={hint} error={error} htmlFor={inputId}>
        <input
          id={inputId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          className={cn(line ? lineClass : controlClass, 'h-auto', className)}
          {...props}
        />
      </Field>
    );
  },
);
Input.displayName = 'Input';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: ReactNode;
}

export function Textarea({ label, hint, className, ...props }: TextareaProps) {
  return (
    <Field label={label} hint={hint}>
      <textarea className={cn(controlClass, 'min-h-24 resize-y', className)} {...props} />
    </Field>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: ReactNode;
}

export function Select({ label, hint, className, children, ...props }: SelectProps) {
  return (
    <Field label={label} hint={hint}>
      <select className={cn(controlClass, 'cursor-pointer', className)} {...props}>
        {children}
      </select>
    </Field>
  );
}
