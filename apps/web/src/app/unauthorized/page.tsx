'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AuthShell, RuledMessage } from '@/features/auth/components/auth-shell';
import { useSignOut } from '@/features/auth/use-sign-out';
import { useAuthStore } from '@/stores/auth-store';

export default function UnauthorizedPage() {
  const email = useAuthStore((state) => state.user?.email);
  const signOut = useSignOut();
  return (
    <AuthShell
      kicker="This one is locked for your account."
      title={
        <>
          No
          <br />
          access.
        </>
      }
    >
      <RuledMessage>
        <p>
          {email ? (
            <>
              Your account, <span className="font-semibold">{email}</span>, can&apos;t open this
              page.
            </>
          ) : (
            "You can't open this page."
          )}{' '}
          It belongs to a workspace you&apos;re not in, or needs a role you don&apos;t have.
        </p>
        <p className="text-base">
          Ask an owner or admin of that workspace to invite you or change your role.
        </p>
      </RuledMessage>
      <div className="flex flex-wrap gap-2.5">
        <Button asChild size="lg" variant="ink">
          <Link href="/dashboard">Go to your boards</Link>
        </Button>
        <Button size="lg" variant="outline" onClick={() => signOut.mutate()}>
          Switch account
        </Button>
      </div>
    </AuthShell>
  );
}
