'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { SettingsSection } from '@/components/common/settings-section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { isStrongPassword, PasswordRules } from '@/features/auth/components/auth-shell';
import { useSignOut } from '@/features/auth/use-sign-out';
import { apiRequest } from '@/lib/api/client';
import { switchTheme } from '@/lib/theme-transition';
import type { AuthPayload, AuthUser } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore, type ThemePreference } from '@/stores/theme-store';

export default function AccountPage() {
  const user = useAuthStore((state) => state.user);
  const setSession = useAuthStore((state) => state.setSession);
  const preference = useThemeStore((state) => state.preference);
  const signOut = useSignOut();
  // Null until edited, so it shows the saved name once the session has loaded.
  const [edited, setName] = useState<string | null>(null);
  const name = edited ?? user?.name ?? '';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const rename = useMutation({
    mutationKey: ['account-rename'],
    meta: { successTitle: 'Name saved', errorTitle: "Couldn't save your name" },
    mutationFn: () =>
      apiRequest<AuthUser>('/api/auth/me', { method: 'PATCH', body: { name: name.trim() } }),
    onSuccess: (next) => {
      const { accessToken, refreshToken } = useAuthStore.getState();
      if (accessToken && refreshToken) setSession({ user: next, accessToken, refreshToken });
    },
  });

  const changePassword = useMutation({
    mutationKey: ['account-password'],
    meta: {
      successTitle: 'Password changed',
      successDescription: 'Other devices were signed out.',
      errorTitle: "Couldn't change your password",
    },
    mutationFn: () =>
      apiRequest<AuthPayload>('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      }),
    onSuccess: (payload) => {
      setSession(payload);
      setCurrentPassword('');
      setNewPassword('');
    },
  });

  return (
    <main>
      <PageHeader crumb="Account" title="Your account" />
      <div className="flex max-w-5xl flex-col gap-10 px-4 py-6 md:px-7">
        <SettingsSection title="Profile">
          <Input
            label="Name"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label="Email"
            value={user?.email ?? ''}
            disabled
            hint="Your email can't be changed yet."
          />
          <Button
            className="self-start"
            loading={rename.isPending}
            disabled={name.trim().length < 2 || name.trim() === user?.name}
            onClick={() => rename.mutate()}
          >
            Save name
          </Button>
        </SettingsSection>

        <SettingsSection
          title="Password"
          description="Changing it signs you out on every other device."
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (currentPassword && isStrongPassword(newPassword)) changePassword.mutate();
            }}
          >
            <Input
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <PasswordRules value={newPassword} />
            <Button
              type="submit"
              className="self-start"
              loading={changePassword.isPending}
              disabled={!currentPassword || !isStrongPassword(newPassword)}
            >
              Change password
            </Button>
          </form>
        </SettingsSection>

        <SettingsSection title="Appearance">
          <Segmented<ThemePreference>
            label="Theme"
            value={preference}
            onChange={(next, event) => {
              const box = event.currentTarget.getBoundingClientRect();
              switchTheme(next, box.left + box.width / 2);
            }}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Match system' },
            ]}
          />
        </SettingsSection>

        <SettingsSection title="Sign out" description="Signs you out on this device only.">
          <Button
            variant="outline"
            className="self-start"
            loading={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </Button>
        </SettingsSection>
      </div>
    </main>
  );
}
