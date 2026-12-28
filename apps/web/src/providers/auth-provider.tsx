'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { keepPush } from '@/features/notifications/push';
import { useAuthStore } from '@/stores/auth-store';

const publicRoutes = new Set([
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/stop-emails',
  '/unauthorized',
  '/invitations/accept',
  '/install',
  '/privacy',
  '/terms',
]);

/** Where to go after signing in: only a path on this site, never another site. */
export const safeNextPath = (next: string | null): string =>
  next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/dashboard';

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { accessToken, hydrated, signedOut } = useAuthStore();
  const userId = useAuthStore((state) => state.user?.id);

  useEffect(() => {
    if (!hydrated) return;
    if (signedOut) {
      // A full load, so nothing of this account stays in memory and no "next" page is kept. Only
      // here: with a second redirect next to it, Safari sometimes cancelled this one.
      window.location.replace('/login');
      return;
    }
    if (!accessToken && !publicRoutes.has(pathname)) {
      const here = `${window.location.pathname}${window.location.search}`;
      router.replace(`/login?next=${encodeURIComponent(here)}`);
    }
    if (accessToken && (pathname === '/login' || pathname === '/signup'))
      router.replace(safeNextPath(new URLSearchParams(window.location.search).get('next')));
  }, [accessToken, hydrated, pathname, router, signedOut]);

  // Nothing from one account may show up for the next person to sign in on this browser.
  useEffect(() => {
    if (hydrated && !accessToken) queryClient.clear();
  }, [accessToken, hydrated, queryClient]);

  // The same for notifications of whoever was signed in on this device before.
  useEffect(() => {
    if (userId) void keepPush(userId).catch(() => undefined);
  }, [userId]);

  // Signing in, out or refreshing in another tab applies here too.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === useAuthStore.persist.getOptions().name)
        void useAuthStore.persist.rehydrate();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return children;
}
