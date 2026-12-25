'use client';

import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api/client';
import type { AuthUser } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';

/** Shown on every signed-in page until someone opens the link we emailed them. */
export function VerifyNotice() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const send = useMutation({
    mutationKey: ['resend-verification'],
    meta: {
      loadingTitle: 'Sending the email',
      successTitle: 'Email sent',
      errorTitle: 'Unable to send the email',
    },
    mutationFn: () => apiRequest<AuthUser>('/api/auth/resend-verification', { method: 'POST' }),
    // Confirmed on another device in the meantime? Then this hides the notice.
    onSuccess: setUser,
  });
  if (!user || user.isVerified) return null;
  return (
    <section
      aria-label="Confirm your email"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-b-[3px] border-ink bg-surface px-4 py-3 md:px-7"
    >
      <p role="status" className="min-w-0 text-[15px] leading-normal">
        {send.isSuccess ? (
          <>
            Sent to <span className="break-words font-semibold">{user.email}</span>. Not there?
            Check your spam folder.
          </>
        ) : (
          <>
            Open the link we emailed to{' '}
            <span className="break-words font-semibold">{user.email}</span>. After that you can
            invite people, and we can email you about your cards.
          </>
        )}
      </p>
      <Button variant="outline" size="sm" loading={send.isPending} onClick={() => send.mutate()}>
        Send again
      </Button>
    </section>
  );
}
