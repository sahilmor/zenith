'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from '@/components/common/logo';
import { CheckIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import { WakeServer } from './wake-server';

interface AuthShellProps {
  kicker: string;
  title: ReactNode;
  children: ReactNode;
  /** A ruled line under the form, such as a link to the other sign-in page. */
  footer?: ReactNode;
}

export function AuthShell({ kicker, title, children, footer }: AuthShellProps) {
  return (
    <main className="flex min-h-(--screen) flex-wrap bg-bg text-ink">
      <WakeServer />
      <section className="flex flex-[1_1_480px] flex-col justify-between gap-12 bg-accent px-6 pb-10 pt-8 text-accent-ink md:px-12 md:pb-12">
        <Link href="/" className="self-start">
          <Logo mono className="text-[26px]" />
        </Link>
        <div>
          <p className="mb-4 max-w-[360px] border-t border-current pt-2 text-[15px] font-medium">
            {kicker}
          </p>
          <h1 className="text-[64px] font-extrabold leading-[0.84] tracking-[-0.055em] sm:text-[96px] xl:text-[120px]">
            {title}
          </h1>
        </div>
      </section>
      <div className="flex flex-[1_1_480px] flex-col justify-center px-6 py-12 md:px-12">
        <div className="flex w-full max-w-[440px] flex-col gap-6">
          {children}
          {footer ? <RuledNote>{footer}</RuledNote> : null}
        </div>
        <nav className="mt-14 flex gap-5 text-[13px] text-muted">
          <Link href="/privacy" className="hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="hover:underline">
            Terms
          </Link>
        </nav>
      </div>
    </main>
  );
}

export const bigButtonClass =
  'flex w-full cursor-pointer items-center gap-2 bg-ink p-5 text-left text-lg font-semibold text-bg hover:bg-accent hover:text-accent-ink disabled:cursor-wait disabled:opacity-60';

export const linkClass = 'font-semibold underline underline-offset-4';

export function RuledNote({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="border-t border-ink pt-3.5 text-[15px] leading-normal">{children}</p>;
}

/** A block under a 3px rule, for messages in place of a form. */
export function RuledMessage({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex flex-col gap-3 border-t-[3px] border-ink pt-4 text-lg leading-normal">
      {children}
    </div>
  );
}

const passwordRules = [
  ['8 or more characters', (value: string) => value.length >= 8],
  ['Upper and lower case letters', (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value)],
  ['At least one number', (value: string) => /\d/.test(value)],
] as const;

export const isStrongPassword = (value: string) => passwordRules.every(([, test]) => test(value));

export function PasswordRules({ value }: Readonly<{ value: string }>) {
  return (
    <ul aria-label="Password rules" className="-mt-3 flex flex-col gap-1.5 text-[13px] font-medium">
      {passwordRules.map(([text, test]) => {
        const ok = test(value);
        return (
          <li key={text} className={cn('flex items-center gap-2.5', !ok && 'text-muted')}>
            {ok ? (
              <span className="flex size-4 items-center justify-center bg-ink text-bg">
                <CheckIcon weight="bold" className="size-3" />
              </span>
            ) : (
              <span className="m-0.5 size-3 border-2 border-current" />
            )}
            {text}
            <span className="sr-only">{ok ? ', done' : ', not yet'}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** After a few seconds of waiting, says why: the server sleeps when nobody uses it. */
export function WakingNotice({ pending }: Readonly<{ pending: boolean }>) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!pending) return setSeconds(0);
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [pending]);
  if (seconds < 4) return null;
  return (
    <div role="status" className="flex flex-col gap-2.5 border-t-[3px] border-accent pt-3">
      <p className="font-semibold">Waking up the server</p>
      <div className="h-1.5 bg-track">
        <div
          className="h-1.5 bg-accent"
          style={{ width: `${Math.min(95, (seconds / 60) * 100)}%` }}
        />
      </div>
      <p className="text-sm leading-normal text-muted">
        After a quiet spell this takes up to a minute. You don&apos;t need to refresh; it carries on
        as soon as the server answers.
      </p>
    </div>
  );
}
