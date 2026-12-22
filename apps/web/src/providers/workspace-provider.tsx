'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function WorkspaceProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, accessToken } = useAuthStore();
  const currentWorkspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  // Only inside the app, so signing up from an invitation never lands on the first-run page.
  const enabled = hydrated && Boolean(accessToken) && pathname.startsWith('/dashboard');
  const workspaces = useWorkspaces(enabled);

  useEffect(() => {
    // Wait for a settled list: a failed or refetching one is not an empty one.
    if (!enabled || !workspaces.isSuccess || workspaces.isFetching) return;
    const items = workspaces.data;
    // No workspace yet: the first-run page names one and its first project.
    if (items.length === 0) {
      router.replace('/onboarding');
      return;
    }
    if (items.some((workspace) => workspace.id === currentWorkspaceId)) return;
    setCurrentWorkspaceId(items[0]?.id ?? null);
    // The open workspace is gone (left, removed or archived): start again from a board.
    if (currentWorkspaceId) router.replace('/dashboard');
  }, [
    currentWorkspaceId,
    enabled,
    router,
    setCurrentWorkspaceId,
    workspaces.data,
    workspaces.isFetching,
    workspaces.isSuccess,
  ]);

  return children;
}
