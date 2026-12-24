'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toolClass } from '@/components/common/page-header';
import { Dropdown } from '@/components/ui/dropdown';
import { BellIcon } from '@/components/ui/icons';
import { Segmented } from '@/components/ui/segmented';
import { useMarkAllAsRead, useNotifications, useUnreadCount } from '../api/notification-hooks';
import { NotificationList } from './notification-list';

export function NotificationBell() {
  const notifications = useNotifications();
  const unread = useUnreadCount();
  const markAll = useMarkAllAsRead();
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const count = unread.data?.count ?? 0;
  const all = notifications.data?.items ?? [];
  const items = tab === 'unread' ? all.filter((item) => !item.isRead) : all;

  return (
    <Dropdown
      label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
      className="w-[420px] p-0"
      trigger={
        <span className={`${toolClass} relative`}>
          <BellIcon className="size-4" />
          {count > 0 ? (
            <span className="absolute -right-2 -top-2 bg-accent px-1 text-[10px] font-extrabold text-accent-ink">
              {count > 99 ? '99+' : count}
            </span>
          ) : null}
        </span>
      }
    >
      <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink px-4 py-3">
        <p className="text-xl font-extrabold tracking-[-0.03em]">Notifications</p>
        {count > 0 ? (
          <button
            type="button"
            data-keep-open
            className="cursor-pointer text-sm font-semibold underline-offset-4 hover:underline"
            onClick={() => markAll.mutate()}
          >
            Mark all read
          </button>
        ) : null}
      </div>
      <div className="px-4 pt-3">
        <Segmented
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'unread', label: `Unread ${count}` },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>
      {notifications.isLoading ? (
        <p className="px-4 py-6 text-sm text-muted">Loading notifications</p>
      ) : items.length > 0 ? (
        <div className="app-scrollbar max-h-[60vh] overflow-y-auto py-2">
          <NotificationList items={items} />
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-muted">
          {tab === 'unread' ? "You're all caught up." : 'No notifications yet.'}
        </p>
      )}
      <Link
        href="/dashboard/account#emails"
        className="block border-t border-soft px-4 py-3 text-sm font-semibold underline-offset-4 hover:underline"
      >
        Choose what to get by email
      </Link>
    </Dropdown>
  );
}
