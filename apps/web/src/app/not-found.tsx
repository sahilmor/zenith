import Link from 'next/link';
import { gridClass, kickerClass, PublicPage } from '@/components/layout/public-page';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <PublicPage>
      <main className={`${gridClass} flex-1 content-start gap-y-6 pb-20 pt-10`}>
        <p className={`${kickerClass} md:col-span-12`}>Error 404</p>
        <p
          aria-hidden="true"
          className="text-[160px] font-extrabold leading-[0.8] tracking-[-0.06em] text-accent md:col-span-12 md:text-[300px]"
        >
          404
        </p>
        <h1 className="text-5xl font-extrabold leading-none tracking-[-0.04em] md:col-span-6">
          This page doesn&apos;t exist.
        </h1>
        <div className="flex flex-col gap-5 md:col-span-6 md:col-start-7">
          <p className="text-lg leading-normal">
            It may have moved, or the link has a typo. Your boards are where you left them.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild size="lg">
              <Link href="/dashboard">Go to your boards</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/">Back to home</Link>
            </Button>
          </div>
        </div>
      </main>
    </PublicPage>
  );
}
