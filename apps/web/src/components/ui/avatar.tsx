import { toneFor } from '@/lib/tone';
import { cn } from '@/lib/utils';

interface AvatarProps {
  name?: string | null | undefined;
  src?: string | null | undefined;
  className?: string;
}

export const initials = (name: string | null | undefined): string =>
  (name ?? '')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

export function Avatar({ name, src, className }: AvatarProps) {
  return (
    <span
      title={name ?? undefined}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center overflow-hidden text-xs font-extrabold',
        toneFor(name ?? '').fill,
        className,
      )}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}
