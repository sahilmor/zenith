'use client';

import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';

export function useSignOut() {
  const clearSession = useAuthStore((state) => state.clearSession);
  return useMutation({
    mutationKey: ['sign-out'],
    meta: {
      loadingTitle: 'Signing out',
      successTitle: 'Signed out',
      errorTitle: 'Sign out failed',
    },
    mutationFn: () =>
      apiRequest<unknown>('/api/auth/logout', {
        method: 'POST',
        body: { refreshToken: useAuthStore.getState().refreshToken },
        skipAuthRefresh: true,
      }),
    onSettled: () => {
      clearSession();
      // A full load, so nothing of this account stays in memory and no "next" page is kept.
      window.location.replace('/login');
    },
  });
}
