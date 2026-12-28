'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Logo } from '@/components/common/logo';
import { gridClass } from '@/components/layout/public-page';
import { Input } from '@/components/ui/input';
import { bigButtonClass, RuledNote, WakingNotice } from '@/features/auth/components/auth-shell';
import { useSignOut } from '@/features/auth/use-sign-out';
import { suggestProjectKey } from '@/features/projects/components/create-project-dialog';
import type { Project } from '@/features/projects/types';
import { workspaceKeys } from '@/features/workspaces/api/workspace-hooks';
import type { Workspace } from '@/features/workspaces/types';
import { apiRequest } from '@/lib/api/client';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const firstName = useAuthStore((state) => state.user?.name.split(' ')[0]);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  const signOut = useSignOut();
  const [workspaceName, setWorkspaceName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [key, setKey] = useState('');
  const projectKey = key || suggestProjectKey(projectName);
  // Kept if the project step fails, so trying again does not make a second workspace.
  const created = useRef<Workspace | null>(null);

  const setup = useMutation({
    mutationKey: ['onboarding'],
    meta: {
      loadingTitle: 'Setting up your workspace',
      successTitle: 'Your board is ready',
      errorTitle: "Couldn't finish setting up",
    },
    mutationFn: async () => {
      created.current ??= await apiRequest<Workspace>('/api/workspaces', {
        method: 'POST',
        body: { name: workspaceName.trim(), visibility: 'private' },
      });
      return apiRequest<Project>(`/api/workspaces/${created.current.id}/projects`, {
        method: 'POST',
        body: { name: projectName.trim(), key: projectKey, visibility: 'private' },
      });
    },
    onSuccess: async (project) => {
      setCurrentWorkspaceId(project.workspaceId);
      await queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      router.replace(`/dashboard/projects/${project.id}`);
    },
  });

  const valid =
    workspaceName.trim().length >= 2 && projectName.trim().length >= 2 && projectKey.length >= 2;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) setup.mutate();
  };

  return (
    <div className="min-h-(--screen) bg-bg text-ink">
      <div className="mx-auto max-w-[1280px] px-5 md:px-12">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b-[3px] border-ink py-6">
          <Logo className="text-[26px]" />
          <button
            type="button"
            onClick={() => signOut.mutate()}
            className="cursor-pointer text-sm font-medium text-muted hover:underline"
          >
            Sign out
          </button>
        </header>
        <section className={`${gridClass} gap-y-10 pb-20 pt-10`}>
          <div className="md:col-span-5">
            <p className="mb-6 border-t border-ink pt-2 text-[13px] font-medium">
              Welcome{firstName ? `, ${firstName}` : ''}
            </p>
            <h1 className="text-[56px] font-extrabold leading-[0.86] tracking-[-0.055em] md:text-[84px]">
              Set up your
              <br />
              workspace.
            </h1>
            <ol className="mt-10 border-t-[3px] border-ink">
              <li className="flex items-baseline gap-4 border-b border-ink py-3">
                <span className="w-10 text-[40px] font-extrabold tracking-[-0.04em] text-accent">
                  1
                </span>
                <span>
                  <b className="block text-lg font-semibold">
                    Name your workspace and first project
                  </b>
                  <span className="text-sm text-muted">You are here</span>
                </span>
              </li>
              <li className="flex items-baseline gap-4 border-b border-ink py-3 text-muted">
                <span className="w-10 text-[40px] font-extrabold tracking-[-0.04em]">2</span>
                <span>
                  <b className="block text-lg font-semibold">Invite your team</b>
                  <span className="text-sm">From the board, or later from Members</span>
                </span>
              </li>
            </ol>
          </div>
          <form
            onSubmit={submit}
            className="flex max-w-[520px] flex-col gap-6 md:col-span-6 md:col-start-7 md:pt-12"
          >
            <Input
              line
              label="Workspace name"
              placeholder="Northwind Studio"
              hint="Usually your team or company name."
              value={workspaceName}
              maxLength={80}
              onChange={(event) => setWorkspaceName(event.target.value)}
            />
            <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-5">
              <Input
                line
                label="First project"
                placeholder="Website relaunch"
                value={projectName}
                maxLength={120}
                onChange={(event) => setProjectName(event.target.value)}
              />
              <Input
                line
                label="Short key"
                placeholder="WEB"
                value={projectKey}
                maxLength={10}
                onChange={(event) =>
                  setKey(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
              />
            </div>
            <button
              type="submit"
              className={`${bigButtonClass} bg-accent text-accent-ink hover:bg-ink hover:text-bg`}
              disabled={!valid || setup.isPending}
            >
              {setup.isPending ? 'Creating workspace' : 'Create workspace'}
            </button>
            <WakingNotice pending={setup.isPending} />
            <RuledNote>
              Your board starts with four columns. Rename them or add more any time.
            </RuledNote>
          </form>
        </section>
      </div>
    </div>
  );
}
