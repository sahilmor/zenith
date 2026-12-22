import Link from 'next/link';
import { AuthShell, linkClass } from '@/features/auth/components/auth-shell';
import { LoginForm } from '@/features/auth/components/login-form';

// Keeps where to go next (such as an invitation) when switching between sign in and sign up.
export default async function LoginPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ next?: string }> }>) {
  const { next } = await searchParams;
  return (
    <AuthShell
      kicker="Your team's board is where you left it."
      title="Sign in."
      footer={
        <>
          No account yet?{' '}
          <Link
            href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'}
            className={linkClass}
          >
            Create one
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
