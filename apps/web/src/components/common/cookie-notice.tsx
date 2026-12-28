'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cleanUrl } from '@/lib/clean-url';
import { useConsentStore } from '@/stores/consent-store';

// Fetched only after someone accepts.
const Analytics = dynamic(() => import('@vercel/analytics/next').then((mod) => mod.Analytics), {
  ssr: false,
});
const SpeedInsights = dynamic(
  () => import('@vercel/speed-insights/next').then((mod) => mod.SpeedInsights),
  { ssr: false },
);

// Checked again for every event, so changing your mind stops it without a reload.
const beforeSend = <TEvent extends { url: string }>(event: TEvent): TEvent | null =>
  useConsentStore.getState().consent === 'accepted' ? { ...event, url: cleanUrl(event.url) } : null;

const buttonClass =
  'h-11 flex-1 cursor-pointer border-2 border-ink px-5 text-[15px] font-semibold hover:bg-ink hover:text-bg';

/** Asks once whether visits and loading speed may be measured, and measures only after a yes. */
export function CookieNotice() {
  const { consent, setConsent } = useConsentStore();
  // The answer is in the browser, so the server can't know it: wait, rather than flash the notice.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  if (consent === 'accepted')
    return (
      <>
        <Analytics beforeSend={beforeSend} />
        <SpeedInsights beforeSend={beforeSend} />
      </>
    );
  if (consent === 'rejected') return null;
  return (
    <section
      aria-label="Cookies and measuring"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex max-w-md flex-col gap-3.5 border-[3px] border-ink bg-surface p-5 text-ink sm:right-auto"
    >
      <p className="text-[15px] leading-normal">
        Zenith needs one cookie to keep you signed in. May we also count page visits and measure
        loading speed? No ads, and nothing from your boards.{' '}
        <Link href="/privacy" className="font-semibold underline underline-offset-4">
          Privacy
        </Link>
      </p>
      <div className="flex gap-2.5">
        <button type="button" className={buttonClass} onClick={() => setConsent('rejected')}>
          Reject
        </button>
        <button type="button" className={buttonClass} onClick={() => setConsent('accepted')}>
          Accept
        </button>
      </div>
    </section>
  );
}

/** Opens the notice again, to change the answer. */
export function CookieSettings({ className }: Readonly<{ className?: string }>) {
  const setConsent = useConsentStore((state) => state.setConsent);
  return (
    <button type="button" className={className} onClick={() => setConsent(null)}>
      Cookie settings
    </button>
  );
}
