'use client';

import type { ReactNode } from 'react';
import { ListIcon, MagnifyingGlassIcon, SidebarSimpleIcon } from '@/components/ui/icons';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { ThemeButton } from './theme-button';
import { useSidebarStore } from '@/stores/sidebar-store';

interface PageHeaderProps {
  crumb?: string;
  title: string;
  description?: string | null | undefined;
  /** Shown before search and notifications, such as who is here. */
  lead?: ReactNode;
  /** Shown after them, such as the page's main button. */
  actions?: ReactNode;
}

export const toolClass =
  'inline-flex h-10 cursor-pointer items-center gap-2 border-2 border-ink bg-surface px-2.5 text-xs font-semibold hover:bg-ink hover:text-bg';

export function PageHeader({ crumb, title, description, lead, actions }: PageHeaderProps) {
  const toggleSidebar = useSidebarStore((state) => state.toggleSidebar);
  const collapsed = useSidebarStore((state) => state.collapsed);
  const setCommandOpen = useSidebarStore((state) => state.setCommandOpen);
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-ink px-4 pb-4 pt-5 md:px-7">
      <div className="flex min-w-0 items-end gap-3">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Open menu"
          className={`${toolClass} lg:hidden`}
        >
          <ListIcon className="size-5" />
        </button>
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Sidebar"
          aria-expanded={!collapsed}
          aria-controls="sidebar"
          aria-keyshortcuts="Control+B"
          title={`${collapsed ? 'Show' : 'Hide'} the sidebar (Ctrl B)`}
          className={`${toolClass} max-lg:hidden`}
        >
          <SidebarSimpleIcon className="size-5" />
        </button>
        <div className="min-w-0">
          {crumb ? <p className="mb-1.5 truncate text-xs font-medium text-muted">{crumb}</p> : null}
          <h1 className="break-words text-[34px] font-extrabold leading-[0.95] tracking-[-0.045em] md:text-[46px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-[15px] leading-normal text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {lead}
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search"
          aria-keyshortcuts="Control+K"
          className={toolClass}
        >
          <MagnifyingGlassIcon className="size-4" />
          <span className="hidden sm:inline">Ctrl K</span>
        </button>
        <ThemeButton className={toolClass} />
        <NotificationBell />
        {actions}
      </div>
    </header>
  );
}
