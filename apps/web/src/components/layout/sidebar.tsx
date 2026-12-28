'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Logo } from '@/components/common/logo';
import { Avatar } from '@/components/ui/avatar';
import { CaretDownIcon, CaretRightIcon, ListChecksIcon, XIcon } from '@/components/ui/icons';
import { useProjects } from '@/features/projects/api/project-hooks';
import { CreateProjectDialog } from '@/features/projects/components/create-project-dialog';
import { useMembers, useTeams, useWorkspaceRole } from '@/features/workspaces/api/workspace-hooks';
import { TeamDialog } from '@/features/workspaces/components/team-dialog';
import { WorkspaceSwitcher } from '@/features/workspaces/components/workspace-switcher';
import { toneFor } from '@/lib/tone';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useSidebarStore } from '@/stores/sidebar-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

const sectionClass =
  'flex justify-between border-t border-ink py-2 text-[11px] font-medium text-muted';
const linkClass = (active: boolean) =>
  cn(
    'flex w-full min-w-0 gap-2 px-2.5 py-2 text-left text-[15px] -outline-offset-2',
    active ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-bg',
  );

/** A part of the sidebar that folds, and stays folded on this device. */
function Section({
  name,
  allHref,
  children,
}: Readonly<{ name: string; allHref: string; children: ReactNode }>) {
  const id = useId();
  const open = !useSidebarStore((state) => state.folded).includes(name);
  const toggleFolded = useSidebarStore((state) => state.toggleFolded);
  const closeMobile = useSidebarStore((state) => state.closeMobile);
  const Caret = open ? CaretDownIcon : CaretRightIcon;
  return (
    <nav aria-label={name}>
      <div className={sectionClass}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => toggleFolded(name)}
          className="flex flex-1 cursor-pointer items-center gap-1.5"
        >
          {name}
          <Caret weight="bold" className="size-2.5" />
        </button>
        <Link href={allHref} onClick={closeMobile} className="font-semibold text-ink">
          All
          <span className="sr-only"> {name.toLowerCase()}</span>
        </Link>
      </div>
      <div id={id} className="fold" inert={!open}>
        <div>{children}</div>
      </div>
    </nav>
  );
}

function SidebarContent() {
  const pathname = usePathname();
  const closeMobile = useSidebarStore((state) => state.closeMobile);
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const user = useAuthStore((state) => state.user);
  const role = useWorkspaceRole(workspaceId);
  const projects = (useProjects(workspaceId).data ?? []).filter((item) => item.status === 'active');
  const members = useMembers(workspaceId).data ?? [];
  const allTeams = useTeams(workspaceId).data ?? [];
  const [createOpen, setCreateOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const canCreate = ['owner', 'admin', 'manager'].includes(role ?? '');
  const canManage = role === 'owner' || role === 'admin';
  // Owners and admins run every team. Everyone else has their own here, and the rest under All.
  const myTeamIds = members.find((member) => member.userId === user?.id)?.teamIds;
  const teams = canManage ? allTeams : allTeams.filter((team) => myTeamIds?.includes(team.id));
  const isAt = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="app-scrollbar flex h-full w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-ink bg-surface px-5 py-5 text-ink">
      <div className="flex items-center justify-between">
        <Link href="/dashboard/projects" onClick={closeMobile}>
          <Logo className="text-2xl" />
        </Link>
        <RadixDialog.Close aria-label="Close menu" className="cursor-pointer p-1 lg:hidden">
          <XIcon className="size-5" />
        </RadixDialog.Close>
      </div>
      <WorkspaceSwitcher />
      <Link
        href="/dashboard/my-work"
        onClick={closeMobile}
        aria-current={isAt('/dashboard/my-work') ? 'page' : undefined}
        className={cn(linkClass(isAt('/dashboard/my-work')), 'font-semibold')}
      >
        <span className="flex h-6 w-9 shrink-0 items-center">
          <ListChecksIcon className="size-5" />
        </span>
        My work
      </Link>
      <Section name="Projects" allHref="/dashboard/projects">
        {projects.map((project) => {
          const active = isAt(`/dashboard/projects/${project.id}`);
          return (
            <Link
              key={project.id}
              href={`/dashboard/projects/${project.id}`}
              onClick={closeMobile}
              aria-current={active ? 'page' : undefined}
              className={linkClass(active)}
            >
              <span
                className={cn(
                  'w-9 shrink-0 text-xs font-semibold leading-6',
                  !active && 'text-muted',
                )}
              >
                {project.key}
              </span>
              <span className="truncate">{project.name}</span>
            </Link>
          );
        })}
        {canCreate ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className={cn(linkClass(false), 'cursor-pointer font-semibold')}
          >
            New project
          </button>
        ) : null}
      </Section>
      {canManage || allTeams.length > 0 ? (
        <Section name="Teams" allHref="/dashboard/teams">
          {teams.map((team) => {
            const active = isAt(`/dashboard/teams/${team.id}`);
            return (
              <Link
                key={team.id}
                href={`/dashboard/teams/${team.id}`}
                onClick={closeMobile}
                aria-current={active ? 'page' : undefined}
                className={linkClass(active)}
              >
                <span className="flex h-6 w-9 shrink-0 items-center">
                  <span
                    className={cn('size-3', active ? 'bg-accent-ink' : toneFor(team.name).fill)}
                  />
                </span>
                <span className="truncate">{team.name}</span>
              </Link>
            );
          })}
          {canManage ? (
            <button
              type="button"
              onClick={() => setTeamOpen(true)}
              className={cn(linkClass(false), 'cursor-pointer font-semibold')}
            >
              New team
            </button>
          ) : teams.length === 0 ? (
            <p className="px-2.5 py-2 text-sm text-muted">You&apos;re not in a team yet.</p>
          ) : null}
        </Section>
      ) : null}
      <nav aria-label="Workspace" className="flex flex-col">
        <span className={sectionClass}>Workspace</span>
        {[
          ['Members', '/dashboard/workspace/members'],
          ['Settings', '/dashboard/workspace/settings'],
        ].map(([label, href]) => (
          <Link
            key={href}
            href={href ?? ''}
            onClick={closeMobile}
            aria-current={isAt(href ?? '') ? 'page' : undefined}
            className={linkClass(isAt(href ?? ''))}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        {/* Not inside the installed app. */}
        <Link
          href="/install"
          onClick={closeMobile}
          className={cn(linkClass(false), 'in-data-app:hidden')}
        >
          Get the app
        </Link>
        <Link
          href="/dashboard/account"
          onClick={closeMobile}
          aria-current={isAt('/dashboard/account') ? 'page' : undefined}
          className={cn(
            'flex min-w-0 items-center gap-2.5 border-t border-ink px-1 pt-3',
            isAt('/dashboard/account') && 'bg-accent pb-2 text-accent-ink',
          )}
        >
          <Avatar name={user?.name} src={user?.avatar} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{user?.name ?? 'Account'}</span>
            <span className="block text-xs capitalize opacity-70">{role ?? 'Account'}</span>
          </span>
        </Link>
      </div>
      <CreateProjectDialog
        open={createOpen}
        workspaceId={workspaceId}
        onClose={() => setCreateOpen(false)}
      />
      {teamOpen ? (
        <TeamDialog
          team={null}
          workspaceId={workspaceId}
          members={members}
          onClose={() => setTeamOpen(false)}
        />
      ) : null}
    </aside>
  );
}

export function Sidebar() {
  const isMobileOpen = useSidebarStore((state) => state.isMobileOpen);
  const collapsed = useSidebarStore((state) => state.collapsed);
  const closeMobile = useSidebarStore((state) => state.closeMobile);
  const pathname = usePathname();
  // Also after making a project or a team from the menu, which opens it.
  useEffect(closeMobile, [closeMobile, pathname]);
  return (
    <>
      <div id="sidebar" inert={collapsed} className="sidebar h-(--screen) shrink-0 max-lg:hidden">
        {/* A dialog root, only so the close button inside has one; it is never opened. */}
        <RadixDialog.Root>
          <SidebarContent />
        </RadixDialog.Root>
      </div>
      <RadixDialog.Root open={isMobileOpen} onOpenChange={(open) => (open ? null : closeMobile())}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="drawer-shade fixed inset-0 z-50 bg-scrim lg:hidden" />
          <RadixDialog.Content
            aria-describedby={undefined}
            className="drawer fixed inset-y-0 left-0 z-50 max-w-[85vw] outline-none lg:hidden"
          >
            <RadixDialog.Title className="sr-only">Menu</RadixDialog.Title>
            <SidebarContent />
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </>
  );
}
