import { WarningIcon } from '@/components/ui/icons';

export function ErrorState({
  title = 'Something went wrong',
  description = 'Please try again.',
}: Readonly<{ title?: string; description?: string }>) {
  return (
    <div role="alert" className="flex gap-3 border-[3px] border-danger bg-surface p-4">
      <WarningIcon className="mt-0.5 size-5 shrink-0 text-danger" />
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
    </div>
  );
}
