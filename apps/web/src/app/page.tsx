import type { Metadata } from 'next';
import Link from 'next/link';
import { gridClass, kickerClass, PublicFooter, PublicPage } from '@/components/layout/public-page';
import { siteDescription, siteUrl } from '@/lib/site';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: { absolute: 'Zenith | A live task board for small teams' },
  alternates: { canonical: '/' },
};

const steps = [
  [
    'Create a workspace',
    'Name it after your team. Your first project and its board are ready at once.',
  ],
  [
    'Invite people by email',
    'They follow the link, set a password and join with the role you chose.',
  ],
  [
    'Work on it together',
    'Add cards, drag them across columns, assign and date them. Everyone sees it as it happens.',
  ],
];

const features = [
  ['Live updates', 'Moves, edits and new cards show for everyone without a refresh.'],
  [
    'People, dates, priority',
    'Put one or more people on a card, give it a due date and a priority. Always clear who and when.',
  ],
  ['Subtasks', 'Split a card into steps and tick them off.'],
  ['Comments', 'Discuss the work on the card. Mention a teammate to bring them in.'],
  ['Notifications', "Know when you're assigned, mentioned, or your card moves."],
  ['Roles', 'Managers and up shape projects. Members work cards. Guests view.'],
];

const questions = [
  [
    'What is Zenith?',
    "A shared task board for small teams. Each project has one board, and every change shows on every teammate's screen right away.",
  ],
  [
    'Do my teammates need an account?',
    'Yes. They create one from the invite email. Invites work for seven days.',
  ],
  [
    'Can I control who changes what?',
    'Yes. Choose a role per person when you invite them, and change it any time in Members.',
  ],
  [
    'Does it work on a phone?',
    'Yes, in the browser on phones, tablets and computers. You can also install it, free. Get the app, at the bottom of this page, shows how.',
  ],
  [
    'What if I forget my password?',
    'Use Forgot password on the sign-in page. The link works for one hour.',
  ],
];

// Tells search engines and answer engines, in their own format, what this page says.
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'Zenith',
      url: `${siteUrl}/`,
      logo: `${siteUrl}/brand/zenith-icon.png`,
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: 'Zenith',
      url: `${siteUrl}/`,
      publisher: { '@id': `${siteUrl}/#organization` },
    },
    {
      '@type': 'SoftwareApplication',
      name: 'Zenith',
      url: `${siteUrl}/`,
      description: siteDescription,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      featureList: features.map(([title]) => title),
      publisher: { '@id': `${siteUrl}/#organization` },
    },
    {
      '@type': 'FAQPage',
      mainEntity: questions.map(([question, answer]) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    },
  ],
};

const sectionClass = `${gridClass} gap-y-4 border-t-[3px] border-ink pb-20 pt-4`;
const sectionHeading = 'text-[15px] font-semibold md:col-span-3';

export default function HomePage() {
  return (
    <PublicPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <main>
        <section className={`${gridClass} gap-y-6 pb-24 pt-10`}>
          <p className={`${kickerClass} md:col-span-3`}>Shared task board for small teams</p>
          <p className={`${kickerClass} hidden text-right md:col-span-9 md:block`}>
            Every change, on every screen, at once
          </p>
          <h1 className="text-[64px] font-extrabold leading-[0.86] tracking-[-0.055em] sm:text-[104px] md:col-span-12 md:mb-8 lg:text-[156px]">
            One board.
            <br />
            Whole team.
            <br />
            {/* Its own box, so the blue stays clear of the letters above it. */}
            <span className="mt-[0.06em] inline-block bg-accent px-[0.08em] pb-[0.04em] pt-[0.02em] leading-[0.82] text-accent-ink">
              Live.
            </span>
          </h1>
          <p className="text-xl leading-normal md:col-span-4 md:col-start-5">
            Zenith puts your team&apos;s work on one board. Move a card and it moves for everyone,
            right away. No refreshing, no status meetings.
          </p>
          <div className="flex flex-col gap-2.5 md:col-span-3 md:col-start-10">
            <Link
              href="/signup"
              className="bg-accent px-5 py-6 text-xl font-semibold text-accent-ink hover:bg-ink hover:text-bg"
            >
              Start a board
            </Link>
            <Link
              href="/login"
              className="border-2 border-ink px-5 py-3.5 font-semibold hover:bg-ink hover:text-bg"
            >
              Sign in
            </Link>
          </div>
        </section>

        <section id="how" className={sectionClass}>
          <h2 className={sectionHeading}>How it works</h2>
          <ol className="md:col-span-9">
            {steps.map(([title, text], index) => (
              <li
                key={title}
                className={cn(
                  'grid grid-cols-[72px_minmax(0,1fr)] gap-x-6 gap-y-2 py-6 md:grid-cols-[140px_minmax(0,1fr)_minmax(0,1fr)]',
                  index === 0 && 'pt-2',
                  index < steps.length - 1 && 'border-b border-ink',
                )}
              >
                <span
                  className={cn(
                    'row-span-2 text-[64px] font-extrabold leading-[0.9] tracking-[-0.05em] md:row-span-1 md:text-[96px]',
                    index === steps.length - 1 && 'text-accent',
                  )}
                >
                  {index + 1}
                </span>
                <h3 className="text-2xl font-semibold tracking-[-0.02em] md:mt-2.5 md:text-[28px]">
                  {title}
                </h3>
                <p className="text-[17px] leading-normal text-muted md:mt-3">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={sectionClass}>
          <h2 className={sectionHeading}>On every card</h2>
          <dl className="grid gap-x-6 sm:grid-cols-2 md:col-span-9">
            {features.map(([title, text]) => (
              <div
                key={title}
                className="border-b border-ink py-5 first:pt-2 sm:[&:nth-child(2)]:pt-2"
              >
                <dt className="mb-1.5 text-[22px] font-semibold tracking-[-0.01em]">{title}</dt>
                <dd className="text-base leading-normal text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="questions" className={sectionClass}>
          <h2 className={sectionHeading}>Questions</h2>
          <div className="md:col-span-9">
            {questions.map(([question, answer]) => (
              <div key={question} className="border-b border-ink py-5 first:pt-2 last:border-0">
                <h3 className="mb-1.5 text-xl font-semibold">{question}</h3>
                <p className="text-base leading-normal text-muted">{answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="-mx-5 flex flex-wrap items-end justify-between gap-8 bg-accent px-5 py-16 text-accent-ink md:-mx-12 md:px-12 md:py-20">
          <h2 className="max-w-[820px] text-[56px] font-extrabold leading-[0.88] tracking-[-0.05em] md:text-[112px]">
            Start your first board.
          </h2>
          <Link
            href="/signup"
            className="bg-surface px-7 py-5 text-lg font-semibold text-ink hover:bg-ink hover:text-bg"
          >
            Create an account
          </Link>
        </section>
      </main>
      <PublicFooter rule={false} />
    </PublicPage>
  );
}
