'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AuthShell,
  bigButtonClass,
  linkClass,
  RuledMessage,
  WakingNotice,
} from '@/features/auth/components/auth-shell';
import { apiRequest } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';

/** From the link in our emails. It asks first: mail programs open links by themselves to check them. */
export default function StopEmailsPage() {
  const token = useSearchParams().get('token') ?? '';
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const stop = useMutation({
    mutationFn: () => apiRequest('/api/auth/stop-emails', { method: 'POST', body: { token } }),
    onSuccess: () => {
      if (user && token.startsWith(user.id)) setUser({ ...user, emails: [] });
    },
  });

  return (
    <AuthShell
      kicker="You choose what we email you."
      title={
        <>
          Emails
          <br />
          {stop.isSuccess ? 'off.' : 'off?'}
        </>
      }
      footer={
        <>
          Only want some of them?{' '}
          <Link href="/dashboard/account#emails" className={linkClass}>
            Choose in your account
          </Link>
        </>
      }
    >
      <RuledMessage>
        <p role="status">
          {stop.isSuccess
            ? 'Done. We no longer email you about cards. Password resets and invites still work.'
            : stop.isError
              ? 'That did not work. Open the link from the email again, or sign in and change it in your account.'
              : 'This turns off emails about cards you are given, mentions, replies and due cards.'}
        </p>
      </RuledMessage>
      {stop.isSuccess ? null : (
        <button
          type="button"
          disabled={stop.isPending}
          onClick={() => stop.mutate()}
          className={bigButtonClass}
        >
          Turn them off
        </button>
      )}
      <WakingNotice pending={stop.isPending} />
    </AuthShell>
  );
}
