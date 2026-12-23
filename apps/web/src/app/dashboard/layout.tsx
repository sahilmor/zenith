import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CommandMenu } from '@/components/layout/command-menu';
import { Sidebar } from '@/components/layout/sidebar';

export const metadata: Metadata = { title: 'Boards' };

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex h-screen min-w-0 overflow-hidden bg-bg text-ink">
      <Sidebar />
      <div className="app-scrollbar flex min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
        {children}
      </div>
      <CommandMenu />
    </div>
  );
}
