'use client';

import { MoonIcon, SunIcon } from '@/components/ui/icons';
import { switchTheme } from '@/lib/theme-transition';

/** One click between light and dark. The icon comes from CSS, so it is right before React loads. */
export function ThemeButton({ className }: Readonly<{ className: string }>) {
  return (
    <button
      type="button"
      aria-label="Switch theme"
      title="Switch theme"
      className={className}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const dark = document.documentElement.classList.contains('dark');
        switchTheme(dark ? 'light' : 'dark', box.left + box.width / 2);
      }}
    >
      <MoonIcon className="size-4 dark:hidden" />
      <SunIcon className="hidden size-4 dark:block" />
    </button>
  );
}
