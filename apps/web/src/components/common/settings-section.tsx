import type { ReactNode } from 'react';
import { sectionTitleClass } from '@/components/ui/table';

export function SettingsSection({
  title,
  description,
  children,
  danger,
}: Readonly<{
  title: string;
  description?: string | undefined;
  children: ReactNode;
  danger?: boolean;
}>) {
  return (
    <section className="grid gap-x-10 gap-y-3 md:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <h2 className={`${sectionTitleClass} ${danger ? 'border-danger' : ''}`}>{title}</h2>
        {description ? <p className="text-sm leading-normal text-muted">{description}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 md:border-t-[3px] md:border-transparent md:pt-2">
        {children}
      </div>
    </section>
  );
}
