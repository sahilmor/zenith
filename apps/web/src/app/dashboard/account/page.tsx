'use client';

import type { EmailKind } from '@pm/types';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { SettingsSection } from '@/components/common/settings-section';
import { Button } from '@/components/ui/button';
import { CheckList } from '@/components/ui/check-list';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { isStrongPassword, PasswordRules } from '@/features/auth/components/auth-shell';
import { useSignOut } from '@/features/auth/use-sign-out';
import { PushSettings } from '@/features/notifications/components/push-settings';
import { keepPush } from '@/features/notifications/push';
import { apiRequest } from '@/lib/api/client';
import { switchTheme } from '@/lib/theme-transition';
import type { AuthPayload, AuthUser } from '@/lib/api/types';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore, type ThemePreference } from '@/stores/theme-store';

const emailOptions = [
  { value: 'assigned', label: 'Cards I am given' },
  { value: 'mentioned', label: 'Mentions and replies' },
  { value: 'daily', label: 'My due cards, each morning' },
] satisfies { value: EmailKind; label: string }[];

export default function AccountPage() {
  const user = useAuthStore((state) => state.user);
  const setSession = useAuthStore((state) => state.setSession);
  const setUser = useAuthStore((state) => state.setUser);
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
    onSuccess: setUser,
  });

  // Null until changed, like the name. The tick shows at once, and goes back if saving fails.
  const [emails, setEmails] = useState<string[] | null>(null);
  const saveEmails = useMutation({
    mutationKey: ['account-emails'],
    // One after the other, so the last choice is the one that stays.
    scope: { id: 'account-emails' },
    meta: {
      loadingTitle: 'Saving your emails',
      successTitle: 'Emails saved',
      errorTitle: "Couldn't save your emails",
    },
    mutationFn: (next: string[]) =>
      apiRequest<AuthUser>('/api/auth/me', {
        method: 'PATCH',
        body: { emails: next, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      }),
    onSuccess: setUser,
    onError: () => setEmails(null),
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
      void keepPush(payload.user.id).catch(() => undefined);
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
          id="emails"
          title="Emails"
          description="Cards and mentions also show under the bell. What you read there within 5 minutes is not emailed."
        >
          <CheckList
            label="Email me about"
            options={emailOptions}
            value={emails ?? user?.emails ?? []}
            onChange={(next) => {
              setEmails(next);
              saveEmails.mutate(next);
            }}
            hint={
              user?.isVerified === false
                ? 'These start once you have confirmed your email address.'
                : "The morning list comes after 8 o'clock, your time, on days when something is due or late."
            }
          />
        </SettingsSection>

        <PushSettings />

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
