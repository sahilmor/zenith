'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader } from '@/components/common/loader';
import { Button } from '@/components/ui/button';
import {
  AuthShell,
  bigButtonClass,
  linkClass,
  RuledMessage,
} from '@/features/auth/components/auth-shell';
import {
  useAcceptInvitation,
  useInvitationPreview,
} from '@/features/workspaces/api/workspace-hooks';
import { roleSummary } from '@/features/workspaces/roles';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const invitedTitle = (
  <>
    You&apos;re
    <br />
    invited.
  </>
);

export default function AcceptInvitationPage() {
  const token = useSearchParams().get('token');
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.hydrated);
  const clearSession = useAuthStore((state) => state.clearSession);
  const setUser = useAuthStore((state) => state.setUser);
  const setCurrentWorkspaceId = useWorkspaceStore((state) => state.setCurrentWorkspaceId);
  const preview = useInvitationPreview(token, hydrated && Boolean(accessToken));
  const accept = useAcceptInvitation();
  const here = `/invitations/accept?token=${token ?? ''}`;
  const invite = preview.data;
  const sameAccount =
    Boolean(user?.email && invite) &&
    normalizeEmail(user?.email ?? '') === normalizeEmail(invite?.email ?? '');

  // Joining uses the invite up, so looking it up again after that fails. That is no error.
  if (!token || accept.isError || (preview.isError && !accept.isSuccess)) {
    return (
      <AuthShell
        kicker="Invites work for seven days, and only once."
        title={
          <>
            Invite
            <br />
            expired.
          </>
        }
      >
        <RuledMessage>
          <p>
            {accept.error instanceof Error
              ? accept.error.message
              : 'This invite has expired, was cancelled, or was already used.'}
          </p>
          <p className="text-base">Ask an owner or admin of the workspace to invite you again.</p>
        </RuledMessage>
        <Link href="/dashboard" className={bigButtonClass}>
          Go to your boards
        </Link>
      </AuthShell>
    );
  }

  if (hydrated && !accessToken) {
    return (
      <AuthShell kicker="A workspace on Zenith is waiting for you." title={invitedTitle}>
        <RuledMessage>
          <p>Sign in or create an account with the email address this invite was sent to.</p>
        </RuledMessage>
        <div className="flex flex-col gap-2.5">
          <Link href={`/signup?next=${encodeURIComponent(here)}`} className={bigButtonClass}>
            Create an account
          </Link>
          <Button asChild size="lg" variant="outline">
            <Link href={`/login?next=${encodeURIComponent(here)}`}>I have an account</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!invite) {
    return (
      <AuthShell kicker="Opening your invite." title={invitedTitle}>
        <Loader />
      </AuthShell>
    );
  }

  if (accept.isSuccess) {
    return (
      <AuthShell
        kicker={`Welcome to ${invite.workspaceName}.`}
        title={
          <>
            You&apos;re
            <br />
            in.
          </>
        }
      >
        <RuledMessage>
          <p>
            You joined <span className="font-semibold">{invite.workspaceName}</span> as{' '}
            {invite.role}.
          </p>
        </RuledMessage>
        <Link href="/dashboard" className={bigButtonClass}>
          Open the board
        </Link>
      </AuthShell>
    );
  }

  const rows = [
    ['Workspace', invite.workspaceName],
    ['Your role', invite.role],
    ['Invited address', invite.email],
    [
      'Invite expires',
      new Date(invite.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    ],
  ];

  return (
    <AuthShell
      kicker={`${invite.workspaceName} is waiting for you.`}
      title={invitedTitle}
      footer={
        sameAccount ? (
          <>
            Signed in as {user?.email}. Not you?{' '}
            <button type="button" className={`${linkClass} cursor-pointer`} onClick={clearSession}>
              Switch account
            </button>
          </>
        ) : null
      }
    >
      <dl className="grid grid-cols-[140px_minmax(0,1fr)] border-t-[3px] border-ink">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="border-b border-soft py-2.5 text-[13px] font-medium text-muted">
              {label}
            </dt>
            <dd className="break-words border-b border-soft py-2.5 font-semibold capitalize first-letter:uppercase">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {sameAccount ? (
        <>
          <p className="text-base leading-normal">{roleSummary[invite.role]}</p>
          <button
            type="button"
            className={bigButtonClass}
            disabled={accept.isPending}
            onClick={() =>
              accept.mutate(token, {
                onSuccess: (workspace) => {
                  setCurrentWorkspaceId(workspace.id);
                  // The invite came by email, so accepting it also confirms the address.
                  if (user) setUser({ ...user, isVerified: true });
                },
              })
            }
          >
            {accept.isPending ? 'Joining' : 'Accept and join'}
          </button>
        </>
      ) : (
        <>
          <RuledMessage>
            <p className="text-base">
              This invite is for <span className="font-semibold">{invite.email}</span>, but you are
              signed in as <span className="font-semibold">{user?.email}</span>. Sign out, then sign
              in with the invited address.
            </p>
          </RuledMessage>
          <button type="button" className={bigButtonClass} onClick={clearSession}>
            Sign out and switch
          </button>
        </>
      )}
    </AuthShell>
  );
}
