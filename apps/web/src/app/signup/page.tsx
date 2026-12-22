import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/auth-shell';
import { SignupForm } from '@/features/auth/components/signup-form';

// Keeps where to go next (such as an invitation) when switching between sign in and sign up.
export default async function SignupPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ next?: string }> }>) {
  const { next } = await searchParams;
  return (
    <AuthShell
      title="Create account"
      description="You get a workspace and a ready-to-use board straight away."
      footer={
        <span>
          Already have an account?{' '}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
            className="font-medium text-white hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
