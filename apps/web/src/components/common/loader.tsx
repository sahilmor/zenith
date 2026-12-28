import { CircleNotchIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

export function Loader({ className }: Readonly<{ className?: string }>) {
  return (
    <span role="status" className="inline-flex">
      <CircleNotchIcon className={cn('size-6 text-accent motion-safe:animate-spin', className)} />
      <span className="sr-only">Loading</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <main className="grid min-h-(--screen) place-items-center bg-bg">
      <Loader className="size-8" />
    </main>
  );
}
