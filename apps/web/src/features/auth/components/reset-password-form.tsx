'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api/client';
import { resetPasswordFormSchema } from '../schemas/auth-schemas';
import {
  AuthShell,
  bigButtonClass,
  linkClass,
  PasswordRules,
  RuledMessage,
  WakingNotice,
} from './auth-shell';

const schema = resetPasswordFormSchema
  .extend({ confirm: z.string() })
  .refine((values) => values.password === values.confirm, {
    message: "The two passwords don't match.",
    path: ['confirm'],
  });
type Values = z.infer<typeof schema>;

const backLink = (
  <Link href="/login" className={linkClass}>
    Back to sign in
  </Link>
);

export function LinkExpired({ what }: Readonly<{ what: 'reset' | 'verify' }>) {
  return (
    <AuthShell
      kicker="Links in our emails work for a limited time."
      title={
        <>
          Link
          <br />
          expired.
        </>
      }
      footer={backLink}
    >
      <RuledMessage>
        <p>This link has expired or was already used.</p>
        <p className="text-base">
          {what === 'reset'
            ? 'Password reset links work for one hour. Ask for a new one and use the latest email.'
            : 'Email check links work for one day, and only once. Sign in: if your address still needs checking, you can send a new link from there.'}
        </p>
      </RuledMessage>
      <Link href={what === 'reset' ? '/forgot-password' : '/login'} className={bigButtonClass}>
        {what === 'reset' ? 'Send a new link' : 'Sign in'}
      </Link>
    </AuthShell>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });
  const mutation = useMutation({
    mutationKey: ['reset-password'],
    meta: {
      loadingTitle: 'Saving new password',
      successTitle: 'Password changed',
      successDescription: 'Sign in with your new password.',
      errorTitle: 'Unable to reset password',
    },
    mutationFn: (values: Values) =>
      apiRequest<unknown>('/api/auth/reset-password', {
        method: 'POST',
        body: { token, password: values.password },
      }),
    onSuccess: () => router.replace('/login'),
  });

  if (
    !token ||
    (mutation.error instanceof Error && /invalid or expired/i.test(mutation.error.message))
  )
    return <LinkExpired what="reset" />;

  return (
    <AuthShell
      kicker="Choose a password you don't use anywhere else."
      title={
        <>
          New
          <br />
          password.
        </>
      }
      footer={backLink}
    >
      <form
        className="flex flex-col gap-6"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Input
          line
          label="New password"
          type="password"
          autoComplete="new-password"
          error={form.formState.errors.password?.message}
          {...form.register('password')}
        />
        <PasswordRules value={form.watch('password')} />
        <Input
          line
          label="Type it again"
          type="password"
          autoComplete="new-password"
          error={form.formState.errors.confirm?.message}
          {...form.register('confirm')}
        />
        <button type="submit" className={bigButtonClass} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving' : 'Save new password'}
        </button>
        <WakingNotice pending={mutation.isPending} />
      </form>
    </AuthShell>
  );
}
