'use client';

import { useMutation } from '@tanstack/react-query';
import { turnOffPush } from '@/features/notifications/push';
import { apiRequest } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';

export function useSignOut() {
  return useMutation({
    mutationKey: ['sign-out'],
    meta: {
      loadingTitle: 'Signing out',
      successTitle: 'Signed out',
      errorTitle: 'Sign out failed',
    },
    mutationFn: async () => {
      // While still signed in, as the server wants to know whose device it is.
      await turnOffPush().catch(() => undefined);
      return apiRequest<unknown>('/api/auth/logout', {
        method: 'POST',
        body: { refreshToken: useAuthStore.getState().refreshToken },
        skipAuthRefresh: true,
      });
    },
    // AuthProvider then goes to the sign in page.
    onSettled: () =>
      useAuthStore.setState({
        user: null,
        accessToken: null,
        refreshToken: null,
        signedOut: true,
      }),
  });
}
