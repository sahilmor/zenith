import { cn } from '@/lib/utils';

interface AvatarProps {
  name?: string | null | undefined;
  src?: string | null | undefined;
  className?: string;
}

const tones = ['bg-ink text-bg', 'bg-accent text-accent-ink', 'bg-chip text-ink'];

export const initials = (name: string | null | undefined): string =>
  (name ?? '')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

export function Avatar({ name, src, className }: AvatarProps) {
  // Same person, same colour, on every screen.
  const tone = tones[[...(name ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3];
  return (
    <span
      title={name ?? undefined}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center overflow-hidden text-xs font-extrabold',
        tone,
        className,
      )}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}
