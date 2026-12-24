'use client';

import type { WorkspaceRole } from '@pm/types';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Skeleton } from '@/components/common/skeleton';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { controlClass } from '@/components/ui/input';
import { sectionTitleClass, tableClass, tdClass, thClass } from '@/components/ui/table';
import { Tag } from '@/components/ui/tag';
import {
  useInvitations,
  useInviteMember,
  useMembers,
  useRemoveMember,
  useTeams,
  useUpdateMemberRole,
  useWorkspaceRole,
  useWorkspaces,
} from '@/features/workspaces/api/workspace-hooks';
import { InviteMemberDialog } from '@/features/workspaces/components/invite-member-dialog';
import { TeamTags } from '@/features/workspaces/components/team-tags';
import { roleSummary } from '@/features/workspaces/roles';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

const roleOptions = ['owner', 'admin', 'manager', 'member', 'guest'] satisfies WorkspaceRole[];
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function WorkspaceMembersPage() {
  const [inviteOpen, setInviteOpen] = useState(useSearchParams().get('invite') === '1');
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const workspace = useWorkspaces().data?.find((item) => item.id === workspaceId);
  const members = useMembers(workspaceId);
  const updateRole = useUpdateMemberRole(workspaceId);
  const removeMember = useRemoveMember(workspaceId);
  const teams = useTeams(workspaceId);
  const resend = useInviteMember(workspaceId);

  const myUserId = useAuthStore((state) => state.user?.id);
  // The notice at the top of the page says why these buttons are off.
  const verified = useAuthStore((state) => state.user?.isVerified ?? false);
  const myRole = useWorkspaceRole(workspaceId);
  const canManage = myRole === 'owner' || myRole === 'admin';
  const invitations = useInvitations(workspaceId, canManage);
  // Only an owner can hand out, change or remove the owner role.
  const roles = roleOptions.filter((role) => role !== 'owner' || myRole === 'owner');
  const now = Date.now();
  const openInvites = (invitations.data ?? []).filter(
    (invite) => invite.status === 'pending' || invite.status === 'expired',
  );

  const remove = (memberId: string, name: string) => {
    if (window.confirm(`Remove ${name} from this workspace? They lose access to every board.`))
      removeMember.mutate(memberId);
  };

  return (
    <main>
      <PageHeader
        crumb={workspace?.name ?? 'Workspace'}
        title="Members"
        description="People see the projects that are open to everyone, and those of their teams."
        actions={
          canManage ? (
            <Button disabled={!verified} onClick={() => setInviteOpen(true)}>
              Invite people
            </Button>
          ) : null
        }
      />
      <div className="grid gap-10 px-4 py-6 md:px-7 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-10">
          <section>
            <h2 className={sectionTitleClass}>
              People{members.data ? ` ${members.data.length}` : ''}
            </h2>
            {members.isLoading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-11 w-full" />
                ))}
              </div>
            ) : members.isError ? (
              <ErrorState
                title="Unable to load members"
                description="Please refresh and try again."
              />
            ) : (
              <div className="app-scrollbar overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr>
                      <th scope="col" className={cn(thClass, 'w-[55%]')}>
                        Person
                      </th>
                      <th scope="col" className={thClass}>
                        Role
                      </th>
                      <th scope="col" className={thClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(members.data ?? []).map((member) => {
                      const me = member.userId === myUserId;
                      const editable = canManage && (member.role !== 'owner' || myRole === 'owner');
                      return (
                        <tr key={member.id}>
                          <td className={tdClass}>
                            <span className="flex min-w-0 items-center gap-3">
                              <Avatar name={member.user?.name} src={member.user?.avatar} />
                              <span className="min-w-0">
                                <span className="flex items-center gap-2 font-semibold">
                                  <span className="truncate">{member.user?.name ?? 'Member'}</span>
                                  {me ? <Tag tone="outline">You</Tag> : null}
                                  {member.status !== 'active' ? (
                                    <Tag tone="chip">{member.status}</Tag>
                                  ) : null}
                                </span>
                                <span className="block truncate text-sm text-muted">
                                  {member.user?.email}
                                </span>
                                {teams.data?.length ? (
                                  <span className="mt-1 block empty:hidden">
                                    <TeamTags teams={teams.data} ids={member.teamIds} />
                                  </span>
                                ) : null}
                              </span>
                            </span>
                          </td>
                          <td className={tdClass}>
                            {editable && !me ? (
                              <select
                                aria-label={`Role for ${member.user?.name ?? 'member'}`}
                                value={member.role}
                                onChange={(event) =>
                                  updateRole.mutate({
                                    memberId: member.id,
                                    input: { role: event.target.value as WorkspaceRole },
                                  })
                                }
                                className={cn(
                                  controlClass,
                                  'w-auto py-1.5 text-sm font-semibold capitalize',
                                )}
                              >
                                {roles.map((role) => (
                                  <option key={role} value={role}>
                                    {role[0]?.toUpperCase()}
                                    {role.slice(1)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-semibold capitalize">{member.role}</span>
                            )}
                          </td>
                          <td className={cn(tdClass, 'pr-0 text-right')}>
                            {editable && !me ? (
                              <Button
                                variant="quiet"
                                size="sm"
                                className="text-danger"
                                onClick={() =>
                                  remove(member.id, member.user?.name ?? 'this member')
                                }
                              >
                                Remove
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {canManage ? (
            <section>
              <h2 className={sectionTitleClass}>Invites {openInvites.length}</h2>
              {openInvites.length === 0 ? (
                <p className="text-[15px] text-muted">
                  No open invites. People you invite show here until they join.
                </p>
              ) : (
                <div className="app-scrollbar overflow-x-auto">
                  <table className={tableClass}>
                    <thead>
                      <tr>
                        <th scope="col" className={cn(thClass, 'w-[45%]')}>
                          Email
                        </th>
                        <th scope="col" className={thClass}>
                          Role
                        </th>
                        <th scope="col" className={thClass}>
                          Sent
                        </th>
                        <th scope="col" className={thClass}>
                          Expires
                        </th>
                        <th scope="col" className={thClass}>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {openInvites.map((invite) => {
                        const expired =
                          invite.status === 'expired' || new Date(invite.expiresAt).getTime() < now;
                        return (
                          <tr key={invite.id}>
                            <td className={cn(tdClass, 'break-all font-semibold')}>
                              {invite.email}
                              {teams.data?.length ? (
                                <span className="mt-1 block empty:hidden">
                                  <TeamTags teams={teams.data} ids={invite.teamIds} />
                                </span>
                              ) : null}
                            </td>
                            <td className={cn(tdClass, 'capitalize')}>{invite.role}</td>
                            <td className={tdClass}>{shortDate(invite.createdAt)}</td>
                            <td className={cn(tdClass, expired && 'font-semibold text-danger')}>
                              {expired ? 'Expired' : shortDate(invite.expiresAt)}
                            </td>
                            <td className={cn(tdClass, 'pr-0 text-right')}>
                              <Button
                                variant="quiet"
                                size="sm"
                                disabled={resend.isPending || !verified}
                                onClick={() =>
                                  resend.mutate({
                                    email: invite.email,
                                    role: invite.role as Exclude<WorkspaceRole, 'owner'>,
                                    teamIds: invite.teamIds,
                                  })
                                }
                              >
                                Resend
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </div>
        <aside>
          <h2 className={sectionTitleClass}>What each role can do</h2>
          <p className="border-b border-soft pb-2.5 text-sm leading-normal text-muted">
            Teams decide which projects someone sees. Owners and admins see them all.
          </p>
          <dl>
            {roleOptions.map((role) => (
              <div key={role} className="border-b border-soft py-2.5">
                <dt className="font-semibold capitalize">{role}</dt>
                <dd className="text-sm leading-normal text-muted">{roleSummary[role]}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
      <InviteMemberDialog
        open={inviteOpen && verified}
        workspaceId={workspaceId}
        onClose={() => setInviteOpen(false)}
      />
    </main>
  );
}
