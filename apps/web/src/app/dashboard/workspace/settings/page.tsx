'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { SettingsSection } from '@/components/common/settings-section';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import {
  useDeleteWorkspace,
  useLeaveWorkspace,
  useUpdateWorkspace,
  useWorkspace,
} from '@/features/workspaces/api/workspace-hooks';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function WorkspaceSettingsPage() {
  const router = useRouter();
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  const workspace = useWorkspace(workspaceId);
  const updateWorkspace = useUpdateWorkspace(workspaceId);
  const deleteWorkspace = useDeleteWorkspace();
  const leaveWorkspace = useLeaveWorkspace();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!workspace.data) return;
    setName(workspace.data.name);
    setDescription(workspace.data.description ?? '');
  }, [workspace.data]);

  const role = workspace.data?.currentUserRole;
  const canManage = role === 'owner' || role === 'admin';
  const gone = () => {
    setCurrentWorkspaceId(null);
    router.replace('/dashboard');
  };

  return (
    <main>
      <PageHeader crumb={workspace.data?.name ?? 'Workspace'} title="Workspace settings" />
      <div className="flex max-w-5xl flex-col gap-10 px-4 py-6 md:px-7">
        {workspace.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : workspace.isError ? (
          <ErrorState
            title="Unable to load workspace"
            description="Please refresh and try again."
          />
        ) : workspace.data ? (
          <>
            <SettingsSection
              title="General"
              description={canManage ? undefined : 'Only owners and admins can change these.'}
            >
              <fieldset disabled={!canManage} className="flex flex-col gap-4">
                <Input
                  label="Name"
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                />
                <Textarea
                  label="Description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </fieldset>
              {canManage ? (
                <Button
                  className="self-start"
                  loading={updateWorkspace.isPending}
                  disabled={name.trim().length < 2}
                  onClick={() =>
                    updateWorkspace.mutate({
                      name: name.trim(),
                      description: description.trim() ? description : null,
                    })
                  }
                >
                  Save changes
                </Button>
              ) : null}
            </SettingsSection>
            <SettingsSection
              title="Leave"
              description="You lose access to every board here until someone invites you again."
            >
              <Button
                variant="danger-outline"
                className="self-start"
                loading={leaveWorkspace.isPending}
                onClick={() => {
                  if (workspaceId && window.confirm(`Leave ${workspace.data?.name}?`))
                    leaveWorkspace.mutate(workspaceId, { onSuccess: gone });
                }}
              >
                Leave workspace
              </Button>
            </SettingsSection>
            {canManage ? (
              <SettingsSection
                danger
                title="Archive"
                description="Everyone loses access to its boards. The data is kept, but it can't be restored from the app."
              >
                <Button
                  variant="danger"
                  className="self-start"
                  loading={deleteWorkspace.isPending}
                  onClick={() => {
                    if (
                      workspaceId &&
                      window.confirm(
                        `Archive ${workspace.data?.name}? Everyone in it loses access.`,
                      )
                    )
                      deleteWorkspace.mutate(workspaceId, { onSuccess: gone });
                  }}
                >
                  Archive workspace
                </Button>
              </SettingsSection>
            ) : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
