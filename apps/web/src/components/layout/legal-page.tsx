import { gridClass, kickerClass, PublicFooter, PublicPage } from './public-page';

interface LegalPageProps {
  title: string;
  intro: string;
  sections: readonly (readonly [string, readonly string[]])[];
}

// ponytail: the text has [PLACEHOLDERS]; it needs filling in and a legal review before launch.
export function LegalPage({ title, intro, sections }: LegalPageProps) {
  return (
    <PublicPage>
      <main className={`${gridClass} flex-1 gap-y-10 pb-24 pt-10`}>
        <div className="md:col-span-12">
          <p className={`${kickerClass} mb-6`}>Legal</p>
          <h1 className="mb-6 text-[72px] font-extrabold leading-[0.86] tracking-[-0.055em] md:text-[128px]">
            {title}
          </h1>
          <p className="max-w-[760px] text-xl leading-normal">{intro}</p>
        </div>
        <nav
          aria-label="On this page"
          className="self-start border-t-[3px] border-ink pt-2 md:sticky md:top-6 md:col-span-3"
        >
          <span className="text-[13px] font-semibold">On this page</span>
          <ol className="mt-2">
            {sections.map(([heading], index) => (
              <li key={heading} className="border-b border-soft">
                <a href={`#s${index + 1}`} className="block py-2 font-medium hover:underline">
                  {heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="border-t-[3px] border-ink pt-4 md:col-span-7 md:col-start-5">
          {sections.map(([heading, paragraphs], index) => (
            <section
              key={heading}
              id={`s${index + 1}`}
              className="scroll-mt-6 border-b border-ink py-6 first:pt-0"
            >
              <h2 className="mb-2.5 text-[28px] font-semibold tracking-[-0.02em]">
                <span className="mr-3 text-accent">{index + 1}</span>
                {heading}
              </h2>
              {paragraphs.map((paragraph) => (
                <p key={paragraph} className="mb-2.5 text-[17px] leading-normal text-muted">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </main>
      <PublicFooter />
    </PublicPage>
  );
}
