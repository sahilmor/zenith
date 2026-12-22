'use client';

import Link from 'next/link';
import { CheckIcon, TrashIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import { useDeleteNotification, useMarkAsRead } from '../api/notification-hooks';
import type { Notification } from '../types';
import { notificationHref, relativeTime } from '../utils';

const iconButton = 'cursor-pointer p-1.5 hover:bg-ink hover:text-bg';

export function NotificationList({ items }: Readonly<{ items: Notification[] }>) {
  const markAsRead = useMarkAsRead();
  const deleteNotification = useDeleteNotification();

  return (
    <ul>
      {items.map((notification) => (
        <li
          key={notification.id}
          className={cn(
            'flex gap-2 border-b border-soft py-3 pl-3 pr-2 last:border-0',
            notification.isRead
              ? 'border-l-[3px] border-l-transparent'
              : 'border-l-[3px] border-l-accent',
          )}
        >
          <Link
            href={notificationHref(notification)}
            className="min-w-0 flex-1"
            onClick={() => {
              if (!notification.isRead) markAsRead.mutate(notification.id);
            }}
          >
            <p className="text-[15px] font-semibold">{notification.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-muted">{notification.message}</p>
            <p className="mt-1 text-xs text-muted">{relativeTime(notification.createdAt)}</p>
          </Link>
          <div className="flex shrink-0 items-start">
            {!notification.isRead ? (
              <button
                type="button"
                className={iconButton}
                onClick={() => markAsRead.mutate(notification.id)}
                aria-label="Mark as read"
                data-keep-open
              >
                <CheckIcon className="size-4" />
              </button>
            ) : null}
            <button
              type="button"
              className={iconButton}
              onClick={() => deleteNotification.mutate(notification.id)}
              aria-label="Delete notification"
              data-keep-open
            >
              <TrashIcon className="size-4" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
