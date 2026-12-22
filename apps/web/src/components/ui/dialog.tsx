'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { XIcon } from './icons';

interface DialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  /** Buttons, right-aligned under a rule. */
  footer?: ReactNode;
  className?: string;
}

export function Dialog({ open, title, children, onClose, footer, className }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <RadixDialog.Content
          aria-describedby={undefined}
          // Start in the first field, not on the Close button in the header.
          onOpenAutoFocus={(event) => {
            const field = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
              'input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
            );
            if (!field) return;
            event.preventDefault();
            field.focus();
          }}
          className={cn(
            'fixed left-1/2 top-[8vh] z-50 flex max-h-[84vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-col border-[3px] border-ink bg-surface text-ink outline-none',
            className,
          )}
        >
          <div className="flex items-center justify-between gap-4 border-b border-ink px-6 py-4">
            <RadixDialog.Title className="min-w-0 break-words text-2xl font-extrabold tracking-[-0.03em]">
              {title}
            </RadixDialog.Title>
            <RadixDialog.Close aria-label="Close dialog" className="cursor-pointer p-1">
              <XIcon className="size-5" />
            </RadixDialog.Close>
          </div>
          <div className="app-scrollbar flex min-h-0 flex-col gap-5 overflow-y-auto px-6 py-5">
            {children}
          </div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-ink px-6 py-4">
              {footer}
            </div>
          ) : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
