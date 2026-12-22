'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api/client';
import { forgotPasswordFormSchema, type ForgotPasswordFormValues } from '../schemas/auth-schemas';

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
      successDescription: 'If an account exists, a reset link has been sent.',
      errorTitle: 'Unable to request reset',
    },
    mutationFn: (values: ForgotPasswordFormValues) =>
      apiRequest<unknown>('/api/auth/forgot-password', { method: 'POST', body: values }),
  });

  if (mutation.isSuccess) {
    return (
      <div className="space-y-3 text-sm leading-6 text-slate-300">
        <p>
          If an account exists for{' '}
          <span className="font-medium text-white">{mutation.variables.email}</span>, a reset link
          is on its way. It works for one hour.
        </p>
        <p>
          No email? Check spam, or{' '}
          <button
            type="button"
            className="font-medium text-white underline"
            onClick={() => mutation.reset()}
          >
            try again
          </button>
          .{' '}
          <Link href="/login" className="font-medium text-white underline">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        error={form.formState.errors.email?.message}
        {...form.register('email')}
      />
      <Button className="w-full" size="lg" loading={mutation.isPending}>
        Send reset link
      </Button>
    </form>
  );
}
