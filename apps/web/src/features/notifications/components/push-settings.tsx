'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { SettingsSection } from '@/components/common/settings-section';
import { CheckList } from '@/components/ui/check-list';
import { useAuthStore } from '@/stores/auth-store';
import { readPush, turnOffPush, turnOnPush } from '../push';

const options = [{ value: 'on', label: 'Cards, mentions and replies' }];

/** Notifications from the device itself. Not there at all when they can't work here. */
export function PushSettings() {
  const userId = useAuthStore((state) => state.user?.id ?? '');
  const push = useQuery({
    queryKey: ['push', userId],
    queryFn: () => readPush(userId),
    enabled: Boolean(userId),
    staleTime: 0,
  });
  const setting = push.data;
  // Null until changed. The tick shows at once, and goes back if it fails.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const change = useMutation({
    mutationKey: ['push'],
    // One after the other, so the last choice is the one that stays.
    scope: { id: 'push' },
    meta: {
      loadingTitle: 'Saving your notifications',
      successTitle: 'Notifications saved',
      errorTitle: "Couldn't change notifications",
    },
    mutationFn: async (on: boolean) => {
      if (!on) await turnOffPush();
      else if (setting && 'publicKey' in setting) await turnOnPush(setting.publicKey, userId);
    },
    onError: () => setChosen(null),
    onSettled: () => push.refetch(),
  });
  if (!setting) return null;

  return (
    <SettingsSection
      id="notifications"
      title="Notifications"
      description="Shown by your phone or computer, even when Zenith is closed."
    >
      {setting.state === 'needs-home-screen' ? (
        <p className="text-[15px] leading-normal">
          On an iPhone or iPad this works once Zenith is on your home screen.{' '}
          <Link href="/install" className="font-semibold underline">
            See how to add it
          </Link>
        </p>
      ) : (
        <CheckList
          label="Notify me on this device about"
          options={options}
          value={(chosen ?? setting.state === 'on') ? ['on'] : []}
          onChange={(next) => {
            setChosen(next.length > 0);
            change.mutate(next.length > 0);
          }}
          disabled={setting.state === 'blocked'}
          hint={
            setting.state === 'blocked'
              ? 'Your browser blocks them. Allow notifications for Zenith in its settings, then open this page again.'
              : 'Each phone or computer has its own switch. Signing out turns it off.'
          }
        />
      )}
    </SettingsSection>
  );
}
