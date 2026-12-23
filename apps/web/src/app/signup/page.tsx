import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell, linkClass } from '@/features/auth/components/auth-shell';
import { SignupForm } from '@/features/auth/components/signup-form';

export const metadata: Metadata = {
  title: 'Create an account',
  description:
    'Create a Zenith account, name your workspace, and get a live task board your whole team can share.',
  alternates: { canonical: '/signup' },
};

// Keeps where to go next (such as an invitation) when switching between sign in and sign up.
export default async function SignupPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ next?: string }> }>) {
  const { next } = await searchParams;
  return (
    <AuthShell
      kicker={
        next?.startsWith('/invitations')
          ? 'Create an account to accept your invite.'
          : 'Create an account, then name your workspace.'
      }
      title={
        <>
          Join your
          <br />
          team.
        </>
      }
      footer={
        <>
          Already have an account?{' '}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
            className={linkClass}
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
