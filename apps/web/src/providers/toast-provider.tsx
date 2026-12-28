'use client';

import { CircleNotchIcon, WarningIcon, XIcon } from '@/components/ui/icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';
import {
  toastManager,
  type ToastInput,
  type ToastItem,
  type ToastVariant,
} from '@/lib/feedback/toast-manager';

interface ToastContextValue {
  notify: (toast: ToastInput) => string;
  update: (id: string, toast: Omit<ToastInput, 'id'>) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const variantStyles: Record<ToastVariant, string> = {
  loading: 'border-2 border-ink bg-surface text-ink',
  success: 'border-2 border-ink bg-ink text-bg',
  error: 'border-[3px] border-danger bg-surface text-ink',
  warning: 'border-[3px] border-ink bg-surface text-ink',
  info: 'border-2 border-ink bg-surface text-ink',
};

const iconFor = (variant: ToastVariant) => {
  if (variant === 'loading')
    return <CircleNotchIcon className="mt-0.5 size-4 text-accent motion-safe:animate-spin" />;
  if (variant === 'error') return <WarningIcon className="mt-0.5 size-5 text-danger" />;
  if (variant === 'warning') return <WarningIcon className="mt-0.5 size-5" />;
  return null;
};

export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => toastManager.subscribe(setToasts), []);

  const notify = useCallback((toast: ToastInput) => toastManager.show(toast), []);
  const update = useCallback(
    (id: string, toast: Omit<ToastInput, 'id'>) => toastManager.update(id, toast),
    [],
  );
  const dismiss = useCallback((id: string) => toastManager.dismiss(id), []);
  const value = useMemo(() => ({ notify, update, dismiss }), [dismiss, notify, update]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5"
        role="status"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: Readonly<{ toast: ToastItem; onDismiss: () => void }>) {
  const actionClass = 'cursor-pointer font-semibold underline underline-offset-4';
  return (
    <div className={cn('flex gap-3 px-4 py-3.5 text-sm', variantStyles[toast.variant])}>
      {iconFor(toast.variant)}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">{toast.title}</div>
        {toast.description ? <div className="mt-0.5 opacity-80">{toast.description}</div> : null}
        {toast.action || toast.undo ? (
          <div className="mt-2 flex gap-4">
            {toast.action ? (
              <button type="button" className={actionClass} onClick={toast.action.onClick}>
                {toast.action.label}
              </button>
            ) : null}
            {toast.undo ? (
              <button type="button" className={actionClass} onClick={toast.undo.onClick}>
                {toast.undo.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        className="h-fit cursor-pointer p-0.5 opacity-70 hover:opacity-100"
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

export const useToast = (): ToastContextValue => {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
};
