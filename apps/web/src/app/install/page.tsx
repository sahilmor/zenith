import type { Metadata } from 'next';
import { gridClass, PublicFooter, PublicPage } from '@/components/layout/public-page';
import { InstallButton } from './install-button';

export const metadata: Metadata = {
  title: 'Get the app',
  description:
    'Install Zenith on an iPhone, an iPad, an Android phone or a computer. It is free and takes a few seconds.',
  alternates: { canonical: '/install' },
};

const apk = 'https://github.com/sahilmor/zenith/releases/latest/download/zenith.apk';

const devices = [
  [
    'iPhone and iPad',
    [
      'Open this page in Safari.',
      'Tap Share. On newer iPhones it is in the menu next to the address.',
      'Tap Add to Home Screen, then Add. It may be behind View More.',
    ],
  ],
  [
    'Android',
    [
      'Open this page in Chrome.',
      'Tap Install Zenith at the top of this page. If it is not there, tap the three dots, then Install and create shortcut.',
      'Tap Install.',
    ],
  ],
  ['Computer', ['In Chrome or Edge, click the install icon at the end of the address bar.']],
  ['Mac, in Safari', ['Open the File menu.', 'Choose Add to Dock, then Add.']],
] as const;

export default function InstallPage() {
  return (
    <PublicPage>
      <main className="flex-1 pb-12 pt-10">
        <h1 className="text-[64px] font-extrabold leading-[0.86] tracking-[-0.055em] md:text-[128px]">
          Get the app
        </h1>
        <p className="mt-6 max-w-[760px] text-xl leading-normal">
          Zenith installs straight from this page. It gets its own icon and window, stays signed in,
          and is always up to date. It is free, and there is no app store in between.
        </p>
        <InstallButton />
        <div className="mt-16">
          {devices.map(([device, steps]) => (
            <section key={device} className={`${gridClass} border-t-[3px] border-ink pb-12 pt-4`}>
              <h2 className="mb-4 text-[28px] font-semibold leading-none tracking-[-0.02em] md:col-span-4">
                {device}
              </h2>
              <div className="md:col-span-8">
                <ol>
                  {steps.map((step, index) => (
                    <li
                      key={step}
                      className="flex gap-5 border-b border-soft py-3 text-[17px] leading-normal first:pt-0"
                    >
                      <span className="font-semibold text-accent">{index + 1}</span>
                      {step}
                    </li>
                  ))}
                </ol>
                {device === 'Android' ? (
                  <p className="mt-4 text-[15px] leading-normal text-muted">
                    No Chrome?{' '}
                    <a href={apk} className="font-semibold text-ink underline hover:text-accent">
                      Download zenith.apk
                    </a>{' '}
                    from GitHub and open it. Your phone asks you to allow installs from your browser
                    first.
                  </p>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      </main>
      <PublicFooter />
    </PublicPage>
  );
}
