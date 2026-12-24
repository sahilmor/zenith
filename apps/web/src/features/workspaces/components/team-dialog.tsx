'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { CheckList } from '@/components/ui/check-list';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useSaveTeam } from '../api/workspace-hooks';
import type { Team, WorkspaceMember } from '../types';

interface TeamDialogProps {
  /** The team to change, or null for a new one. */
  team: Team | null;
  workspaceId: string | null;
  members: readonly WorkspaceMember[];
  onClose: () => void;
}

/** Rendered only while open, so it starts from the team as it is now. */
export function TeamDialog({ team, workspaceId, members, onClose }: TeamDialogProps) {
  const [name, setName] = useState(team?.name ?? '');
  const [memberIds, setMemberIds] = useState(() =>
    team
      ? members.filter((member) => member.teamIds.includes(team.id)).map((member) => member.userId)
      : [],
  );
  const save = useSaveTeam(workspaceId, team?.id);
  const router = useRouter();
  const submit = () =>
    save.mutate(
      { name: name.trim(), memberIds },
      {
        onSuccess: (saved) => {
          onClose();
          if (!team) router.push(`/dashboard/teams/${saved.id}`);
        },
      },
    );

  return (
    <Dialog
      open
      title={team ? 'Edit team' : 'New team'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={name.trim().length < 2} loading={save.isPending} onClick={submit}>
            {team ? 'Save team' : 'Create team'}
          </Button>
        </>
      }
    >
      <Input
        label="Name"
        placeholder="Frontend"
        value={name}
        maxLength={50}
        onChange={(event) => setName(event.target.value)}
      />
      <CheckList
        label="People"
        value={memberIds}
        onChange={setMemberIds}
        options={members
          .filter((member) => member.status === 'active')
          .map((member) => ({
            value: member.userId,
            label: member.user?.name ?? 'Member',
            detail: member.role[0]?.toUpperCase() + member.role.slice(1),
            lead: (
              <Avatar
                name={member.user?.name}
                src={member.user?.avatar}
                className="size-6 text-[9px]"
              />
            ),
          }))}
      />
      <p className="border-t border-ink pt-3 text-sm leading-normal">
        People can be in several teams. Choose which projects a team sees in each project&apos;s
        settings. Owners and admins see every project.
      </p>
    </Dialog>
  );
}
