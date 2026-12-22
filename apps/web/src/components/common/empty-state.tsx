import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="border border-dashed border-ink p-6 md:p-8">
      <h3 className="text-xl font-extrabold tracking-[-0.02em]">{title}</h3>
      <p className="mt-1.5 max-w-xl text-[15px] text-muted">{description}</p>
      {action ? <div className="mt-4 flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}
