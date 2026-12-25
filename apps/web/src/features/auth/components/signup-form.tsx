'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api/client';
import type { AuthPayload } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';
import { signupFormSchema, type SignupFormValues } from '../schemas/auth-schemas';
import { bigButtonClass, linkClass, PasswordRules, WakingNotice } from './auth-shell';

export function SignupForm() {
  const setSession = useAuthStore((state) => state.setSession);
  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const mutation = useMutation({
    mutationKey: ['create-account'],
    meta: {
      loadingTitle: 'Creating account',
      successTitle: 'Account created',
      errorTitle: 'Unable to create account',
    },
    mutationFn: (values: SignupFormValues) =>
      apiRequest<AuthPayload>('/api/auth/signup', {
        method: 'POST',
        // The time zone is for the morning email, so it comes in their own morning.
        body: { ...values, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      }),
    onSuccess: (payload) => setSession(payload),
  });
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <Input
        line
        label="Your name"
        autoComplete="name"
        error={form.formState.errors.name?.message}
        {...form.register('name')}
      />
      <Input
        line
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        error={form.formState.errors.email?.message}
        {...form.register('email')}
      />
      <Input
        line
        label="Password"
        type="password"
        autoComplete="new-password"
        error={form.formState.errors.password?.message}
        {...form.register('password')}
      />
      <PasswordRules value={form.watch('password')} />
      <button type="submit" className={bigButtonClass} disabled={mutation.isPending}>
        {mutation.isPending ? 'Creating account' : 'Create account'}
      </button>
      <WakingNotice pending={mutation.isPending} />
      <p className="-mt-2 text-[13px] leading-normal text-muted">
        By creating an account you agree to the{' '}
        <Link href="/terms" className={linkClass}>
          Terms
        </Link>{' '}
        and the{' '}
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>{' '}
        notice. We email you about your cards, and you can turn that off in your account.
      </p>
    </form>
  );
}
