'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { apiMutation } from '@/lib/api/client';
import type { AuthPayload } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';
import { loginFormSchema, type LoginFormValues } from '../schemas/auth-schemas';
import { bigButtonClass, WakingNotice } from './auth-shell';

export function LoginForm() {
  const setSession = useAuthStore((state) => state.setSession);
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: '', password: '' },
  });
  const mutation = useMutation({
    mutationKey: ['sign-in'],
    meta: {
      loadingTitle: 'Signing in',
      successTitle: 'Signed in',
      errorTitle: 'Unable to sign in',
    },
    mutationFn: (values: LoginFormValues) =>
      apiMutation<AuthPayload, LoginFormValues>('/api/auth/login', values),
    onSuccess: (payload) => setSession(payload),
  });
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <Input
        line
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        error={form.formState.errors.email?.message}
        {...form.register('email')}
      />
      <div className="flex flex-col gap-2">
        <Input
          line
          label="Password"
          type="password"
          autoComplete="current-password"
          error={form.formState.errors.password?.message}
          {...form.register('password')}
        />
        <Link
          href="/forgot-password"
          className="self-end text-sm font-medium text-accent hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <button type="submit" className={bigButtonClass} disabled={mutation.isPending}>
        {mutation.isPending ? 'Signing in' : 'Sign in'}
      </button>
      <WakingNotice pending={mutation.isPending} />
    </form>
  );
}
