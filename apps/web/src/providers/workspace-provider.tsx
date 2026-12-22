'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useCreateWorkspace, useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function WorkspaceProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, accessToken, user } = useAuthStore();
  const currentWorkspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  // Only inside the app, so signing up from an invitation does not also make a workspace.
  const enabled = hydrated && Boolean(accessToken) && pathname.startsWith('/dashboard');
  const workspaces = useWorkspaces(enabled);
  const { mutate: createWorkspace, isPending, isError } = useCreateWorkspace();

  useEffect(() => {
    // Wait for a settled list: a failed or refetching one is not an empty one.
    if (!enabled || !workspaces.isSuccess || workspaces.isFetching) return;
    const items = workspaces.data;
    if (items.length === 0) {
      if (isPending || isError) return;
      createWorkspace(
        { name: user?.name ? `${user.name}'s Workspace` : 'My Workspace', visibility: 'private' },
        { onSuccess: (workspace) => setCurrentWorkspaceId(workspace.id) },
      );
      return;
    }
    if (items.some((workspace) => workspace.id === currentWorkspaceId)) return;
    setCurrentWorkspaceId(items[0]?.id ?? null);
    // The open workspace is gone (left, removed or archived): start again from a board.
    if (currentWorkspaceId) router.replace('/dashboard');
  }, [
    createWorkspace,
    currentWorkspaceId,
    enabled,
    isError,
    isPending,
    router,
    setCurrentWorkspaceId,
    user?.name,
    workspaces.data,
    workspaces.isFetching,
    workspaces.isSuccess,
  ]);

  return children;
}
