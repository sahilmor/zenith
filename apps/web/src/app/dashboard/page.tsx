'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { Loader } from '@/components/common/loader';
import { useProjects } from '@/features/projects/api/project-hooks';
import { useWorkspaces } from '@/features/workspaces/api/workspace-hooks';
import { useWorkspaceStore } from '@/stores/workspace-store';

/** Sends people straight to a board: the last one they opened, or else the first. */
export default function DashboardPage() {
  const router = useRouter();
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const lastProjectId = useWorkspaceStore((state) => state.lastProjectId);
  const workspaces = useWorkspaces();
  const projects = useProjects(workspaceId);

  useEffect(() => {
    if (!projects.data) return;
    const active = projects.data.filter((project) => project.status === 'active');
    const project = active.find((item) => item.id === lastProjectId) ?? active[0];
    router.replace(project ? `/dashboard/projects/${project.id}` : '/dashboard/projects');
  }, [lastProjectId, projects.data, router]);

  return (
    <main className="grid min-h-full place-items-center p-6">
      {projects.isError || workspaces.isError ? (
        <ErrorState title="Unable to open your board" description="Please refresh and try again." />
      ) : (
        <Loader />
      )}
    </main>
  );
}
