'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Skeleton } from '@/components/common/skeleton';
import { menuItemClass, Dropdown } from '@/components/ui/dropdown';
import { CaretDownIcon, CheckIcon } from '@/components/ui/icons';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useWorkspaces } from '../api/workspace-hooks';
import { CreateWorkspaceDialog } from './create-workspace-dialog';

export function WorkspaceSwitcher() {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const currentWorkspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  const workspaces = useWorkspaces();
  const items = workspaces.data ?? [];
  const current = items.find((workspace) => workspace.id === currentWorkspaceId) ?? items[0];

  if (workspaces.isLoading) return <Skeleton className="h-12 w-full" />;

  return (
    <>
      <Dropdown
        label={`Workspace: ${current?.name ?? 'none'}. Switch workspace`}
        align="start"
        triggerClassName="w-full"
        trigger={
          <span className="flex w-full items-center justify-between gap-2 border-t-[3px] border-ink pt-2 text-left">
            <span className="min-w-0">
              <span className="block text-[11px] font-medium text-muted">Workspace</span>
              <span className="block truncate text-base font-semibold">
                {current?.name ?? 'Workspace'}
              </span>
            </span>
            <CaretDownIcon className="size-4 shrink-0" />
          </span>
        }
      >
        <div className="app-scrollbar max-h-72 overflow-y-auto">
          {items.map((workspace) => (
            <button
              type="button"
              key={workspace.id}
              onClick={() => {
                setCurrentWorkspaceId(workspace.id);
                router.push('/dashboard');
              }}
              className={menuItemClass}
            >
              <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
              {workspace.id === current?.id ? <CheckIcon className="size-4" /> : null}
            </button>
          ))}
        </div>
        <div className="my-1 h-px bg-ink" />
        <button
          type="button"
          className={`${menuItemClass} font-semibold`}
          onClick={() => setCreateOpen(true)}
        >
          New workspace
        </button>
      </Dropdown>
      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
