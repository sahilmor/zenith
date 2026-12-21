import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-center text-white">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.35em] text-indigo-300">404</p>
        <h1 className="mt-4 text-4xl font-semibold">Page not found</h1>
        <p className="mt-3 max-w-md text-slate-400">This page does not exist or has moved.</p>
        <Button asChild className="mt-8">
          <Link href="/dashboard">Back to your board</Link>
        </Button>
      </div>
    </main>
  );
}
