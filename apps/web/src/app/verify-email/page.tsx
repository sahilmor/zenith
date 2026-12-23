'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Loader } from '@/components/common/loader';
import { CheckIcon } from '@/components/ui/icons';
import { AuthShell, bigButtonClass, RuledMessage } from '@/features/auth/components/auth-shell';
import { LinkExpired } from '@/features/auth/components/reset-password-form';
import { apiRequest } from '@/lib/api/client';
import type { AuthPayload } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';

export default function VerifyEmailPage() {
  const token = useSearchParams().get('token');
  const setSession = useAuthStore((state) => state.setSession);
  const verify = useMutation({
    mutationFn: () =>
      apiRequest<AuthPayload>('/api/auth/verify-email', { method: 'POST', body: { token } }),
    onSuccess: setSession,
  });

  useEffect(() => {
    if (token && verify.isIdle) verify.mutate();
  }, [token, verify]);

  if (!token || verify.isError) return <LinkExpired what="verify" />;

  return (
    <AuthShell
      kicker="Thanks for confirming your address."
      title={
        <>
          Email
          <br />
          {verify.isSuccess ? 'verified.' : 'check.'}
        </>
      }
    >
      {verify.isSuccess ? (
        <>
          <div className="flex items-start gap-4 border-t-[3px] border-ink pt-4">
            <span className="flex shrink-0 bg-accent p-2.5 text-accent-ink">
              <CheckIcon weight="bold" className="size-7" />
            </span>
            <p className="text-lg leading-normal">
              <span className="font-semibold">{verify.data.user.email}</span> is confirmed. You can
              invite people to your workspace now.
            </p>
          </div>
          <Link href="/dashboard" className={bigButtonClass}>
            Open your boards
          </Link>
        </>
      ) : (
        <RuledMessage>
          <span className="flex items-center gap-3">
            <Loader />
            Checking your link
          </span>
        </RuledMessage>
      )}
    </AuthShell>
  );
}
