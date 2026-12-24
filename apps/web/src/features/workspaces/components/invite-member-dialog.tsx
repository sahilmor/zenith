'use client';

import type { WorkspaceRole } from '@pm/types';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Select, Textarea } from '@/components/ui/input';
import { CheckList } from '@/components/ui/check-list';
import { useInviteMember, useTeams } from '../api/workspace-hooks';

const inviteRoles = {
  member: 'Member: works on cards',
  guest: 'Guest: can only view',
  manager: 'Manager: also manages projects and columns',
  admin: 'Admin: also manages people',
} satisfies Partial<Record<WorkspaceRole, string>>;

interface InviteMemberDialogProps {
  open: boolean;
  workspaceId: string | null;
  onClose: () => void;
}

export const parseEmails = (text: string): string[] => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)),
  ),
];

export function InviteMemberDialog({ open, workspaceId, onClose }: InviteMemberDialogProps) {
  const [text, setText] = useState('');
  const [role, setRole] = useState<keyof typeof inviteRoles>('member');
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const teams = useTeams(workspaceId).data ?? [];
  const [sending, setSending] = useState(false);
  const invite = useInviteMember(workspaceId);
  const emails = parseEmails(text);

  const submit = async () => {
    setSending(true);
    // One at a time; any that fail stay in the box to try again.
    const failed: string[] = [];
    for (const email of emails) {
      await invite.mutateAsync({ email, role, teamIds }).catch(() => failed.push(email));
    }
    setSending(false);
    setText(failed.join('\n'));
    if (failed.length === 0) onClose();
  };

  return (
    <Dialog
      open={open}
      title="Invite people"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!workspaceId || emails.length === 0} loading={sending} onClick={submit}>
            {emails.length > 1 ? `Send ${emails.length} invites` : 'Send invite'}
          </Button>
        </>
      }
    >
      <Textarea
        label="Email addresses"
        hint="One per line, or separated by commas."
        placeholder={'noor@company.com\neli@company.com'}
        rows={4}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Select
        label="Role"
        value={role}
        onChange={(event) => setRole(event.target.value as keyof typeof inviteRoles)}
      >
        {Object.entries(inviteRoles).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {teams.length > 0 ? (
        <CheckList
          label="Teams"
          hint="Optional. They see what is open to everyone, and what is for their teams."
          value={teamIds}
          onChange={setTeamIds}
          options={teams.map((team) => ({ value: team.id, label: team.name }))}
        />
      ) : null}
      <p className="border-t border-ink pt-3 text-sm leading-normal">
        Each person gets an email with a link. Invites work for seven days. You can change roles
        later.
      </p>
    </Dialog>
  );
}
