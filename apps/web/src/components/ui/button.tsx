import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { CircleNotchIcon } from './icons';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ink' | 'outline' | 'quiet' | 'danger' | 'danger-outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  asChild?: boolean;
  loading?: boolean;
}

const variants = {
  primary: 'bg-accent text-accent-ink hover:bg-ink hover:text-bg',
  ink: 'bg-ink text-bg hover:bg-accent hover:text-accent-ink',
  outline: 'border-2 border-ink text-ink hover:bg-ink hover:text-bg',
  quiet: 'px-0 text-ink underline-offset-4 hover:underline',
  danger: 'bg-danger text-bg hover:bg-ink',
  'danger-outline': 'border-2 border-danger text-danger hover:bg-danger hover:text-bg',
};

const sizes = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-[15px]',
  lg: 'h-14 px-6 text-lg',
  icon: 'size-10',
};

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  asChild,
  loading,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap font-semibold disabled:pointer-events-none disabled:opacity-40',
        sizes[size],
        variants[variant],
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <CircleNotchIcon className="size-4 motion-safe:animate-spin" /> : null}
          {children}
        </>
      )}
    </Component>
  );
}

export type { ButtonProps };
