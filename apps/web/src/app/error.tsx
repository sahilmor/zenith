'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Logo } from '@/components/common/logo';
import { gridClass, kickerClass } from '@/components/layout/public-page';
import { Button } from '@/components/ui/button';
import { WarningIcon } from '@/components/ui/icons';
import { reportError } from '@/lib/error-tracking';

export default function GlobalError({
  error,
  reset,
}: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  useEffect(() => reportError(error), [error]);
  return (
    <div className="min-h-(--screen) bg-bg text-ink">
      <div className="mx-auto flex min-h-(--screen) max-w-[1280px] flex-col px-5 md:px-12">
        <header className="flex items-center justify-between border-b-[3px] border-ink py-6">
          <Link href="/">
            <Logo className="text-[26px]" />
          </Link>
          <Link href="/dashboard" className="text-[15px] font-semibold hover:underline">
            Go to your boards
          </Link>
        </header>
        <main className={`${gridClass} flex-1 content-start gap-y-6 pb-20 pt-10`}>
          <p className={`${kickerClass} md:col-span-12`}>Error</p>
          <div className="flex items-start gap-7 md:col-span-12 md:mb-6">
            <span className="hidden bg-ink p-4 text-bg sm:flex">
              <WarningIcon className="size-16" />
            </span>
            <h1 className="text-[64px] font-extrabold leading-[0.86] tracking-[-0.055em] md:text-[128px]">
              Something
              <br />
              went wrong.
            </h1>
          </div>
          <div className="flex flex-col gap-5 md:col-span-5 md:col-start-5">
            <p className="text-lg leading-normal">
              This page couldn&apos;t load. Anything you saved before is safe. Try again, and if it
              keeps happening, send us the reference below.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button size="lg" onClick={reset}>
                Try again
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/dashboard">Go to your boards</Link>
              </Button>
            </div>
            {error.digest ? (
              <p className="border-t border-ink pt-3 text-[13px] text-muted">
                Reference <span className="font-semibold text-ink">{error.digest}</span>
              </p>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
