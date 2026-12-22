'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api/client';
import { forgotPasswordFormSchema, type ForgotPasswordFormValues } from '../schemas/auth-schemas';
import { AuthShell, bigButtonClass, linkClass, RuledMessage, WakingNotice } from './auth-shell';

const backLink = (
  <Link href="/login" className={linkClass}>
    Back to sign in
  </Link>
);

export function ForgotPasswordForm() {
  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: { email: '' },
  });
  const mutation = useMutation({
    mutationKey: ['forgot-password'],
    meta: {
      loadingTitle: 'Sending reset link',
      successTitle: 'Check your email',
      errorTitle: 'Unable to request reset',
    },
    mutationFn: (values: ForgotPasswordFormValues) =>
      apiRequest<unknown>('/api/auth/forgot-password', { method: 'POST', body: values }),
  });

  if (mutation.isSuccess) {
    return (
      <AuthShell
        kicker="One email, one link, valid for an hour."
        title={
          <>
            Check your
            <br />
            email.
          </>
        }
        footer={backLink}
      >
        <RuledMessage>
          <p>
            If an account exists for{' '}
            <span className="font-semibold">{mutation.variables.email}</span>, a reset link is on
            its way. It works for one hour.
          </p>
          <p className="text-base">
            Nothing after a few minutes? Check your spam folder, or send it again.
          </p>
        </RuledMessage>
        <div className="flex flex-wrap gap-2.5">
          <Button
            size="lg"
            variant="outline"
            loading={mutation.isPending}
            onClick={() => mutation.mutate(mutation.variables)}
          >
            Send again
          </Button>
          <Button size="lg" variant="quiet" onClick={() => mutation.reset()}>
            Use a different email
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      kicker="It happens. We'll email you a link to choose a new one."
      title={
        <>
          Forgot
          <br />
          password?
        </>
      }
      footer={<>Remembered it? {backLink}</>}
    >
      <form
        className="flex flex-col gap-6"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <Input
          line
          label="Email"
          type="email"
          autoComplete="email"
          hint="Use the address you signed up with."
          error={form.formState.errors.email?.message}
          {...form.register('email')}
        />
        <button type="submit" className={bigButtonClass} disabled={mutation.isPending}>
          {mutation.isPending ? 'Sending' : 'Send reset link'}
        </button>
        <WakingNotice pending={mutation.isPending} />
      </form>
    </AuthShell>
  );
}
