import { cn } from '@/lib/utils';

// Static grey blocks in the shape of what is loading.
export function Skeleton({ className }: Readonly<{ className?: string }>) {
  return <div aria-hidden="true" className={cn('bg-track', className)} />;
}
