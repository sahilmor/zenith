import { cn } from '@/lib/utils';

/** The mark on a 64 by 64 grid: a Z built like a board, with one card lifted to its highest point. */
export const markPath = 'M0 0H41V17H0ZM42 23H64L30 47H64V64H0V52Z';
export const cardPath = 'M47 0H64V17H47Z';

interface LogoProps {
  className?: string;
  /** One colour, for use on cobalt. */
  mono?: boolean;
}

/** The mark and the name. Size it with a text size. */
export function Logo({ className, mono = false }: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-[0.32em] font-extrabold tracking-[-0.04em]',
        className,
      )}
    >
      <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" className="size-[0.8em]">
        <path d={markPath} />
        <path d={cardPath} className={mono ? undefined : 'fill-accent'} />
      </svg>
      Zenith
    </span>
  );
}
