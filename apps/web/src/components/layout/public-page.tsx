import Link from 'next/link';
import type { ReactNode } from 'react';
import { CookieSettings } from '@/components/common/cookie-notice';
import { Logo } from '@/components/common/logo';
import { ThemeButton } from '@/components/common/theme-button';

export const kickerClass = 'border-t border-ink pt-2 text-[15px] font-medium';
export const gridClass = 'grid grid-cols-1 gap-x-6 md:grid-cols-12';

export function PublicHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-6 border-b-[3px] border-ink py-6">
      <Link href="/">
        <Logo className="text-[26px]" />
      </Link>
      <nav className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[15px] font-medium">
        <Link href="/#how" className="hidden hover:underline sm:inline">
          How it works
        </Link>
        <Link href="/#questions" className="hidden hover:underline sm:inline">
          Questions
        </Link>
        <Link href="/login" className="hover:underline">
          Sign in
        </Link>
        <ThemeButton className="grid size-11 cursor-pointer place-items-center border-2 border-ink hover:bg-ink hover:text-bg" />
        <Link
          href="/signup"
          className="bg-accent px-5 py-3 text-accent-ink hover:bg-ink hover:text-bg"
        >
          Start a board
        </Link>
      </nav>
    </header>
  );
}

export function PublicFooter({ rule = true }: Readonly<{ rule?: boolean }>) {
  return (
    <footer
      className={`${gridClass} gap-y-4 pb-12 pt-7 text-sm ${rule ? 'border-t-[3px] border-ink' : ''}`}
    >
      <Logo className="text-xl md:col-span-3" />
      <nav className="flex flex-wrap gap-6 font-medium md:col-span-6">
        <Link href="/install" className="hover:underline">
          Get the app
        </Link>
        <Link href="/privacy" className="hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="hover:underline">
          Terms
        </Link>
        <Link href="/login" className="hover:underline">
          Sign in
        </Link>
        <Link href="/signup" className="hover:underline">
          Create account
        </Link>
        <CookieSettings className="cursor-pointer hover:underline" />
      </nav>
      <span className="text-muted md:col-span-3 md:text-right">2026 Zenith</span>
    </footer>
  );
}

export function PublicPage({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="min-h-(--screen) bg-bg text-ink">
      <div className="mx-auto flex min-h-(--screen) max-w-[1280px] flex-col px-5 md:px-12">
        <PublicHeader />
        {children}
      </div>
    </div>
  );
}
