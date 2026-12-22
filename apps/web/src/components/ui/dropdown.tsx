'use client';

import * as Popover from '@radix-ui/react-popover';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface DropdownProps {
  trigger: ReactNode;
  /** What the trigger opens, for people who cannot see it. */
  label: string;
  children: ReactNode;
  align?: 'start' | 'end';
  className?: string;
  triggerClassName?: string;
}

export const menuItemClass =
  'flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-bg';

export function Dropdown({
  trigger,
  label,
  children,
  align = 'end',
  className,
  triggerClassName,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={label}
        className={cn('min-w-0 cursor-pointer', triggerClassName)}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={8}
          collisionPadding={16}
          // Picking something closes the menu; buttons marked data-keep-open (like delete) keep it.
          onClick={(event) => {
            if ((event.target as Element).closest('a, button:not([data-keep-open])'))
              setOpen(false);
          }}
          className={cn(
            'z-40 w-max min-w-56 max-w-[calc(100vw-2rem)] border-2 border-ink bg-surface p-1 text-ink outline-none',
            className,
          )}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
