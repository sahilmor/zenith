'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface DropdownProps {
  trigger: ReactNode;
  /** What the trigger opens, for people who cannot see it. */
  label: string;
  children: ReactNode;
}

export function Dropdown({ trigger, label, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        aria-expanded={open}
        className="min-w-0 max-w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
      >
        {trigger}
      </button>
      {open ? (
        <div
          // Picking something closes the menu; buttons marked data-keep-open (like delete) keep it.
          onClick={(event) => {
            if ((event.target as Element).closest('a, button:not([data-keep-open])'))
              setOpen(false);
          }}
          className="absolute right-0 top-12 z-40 w-max min-w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--app-border)] bg-[var(--app-panel)] p-2 text-[var(--app-text)] shadow-2xl shadow-black/30"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
