'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { MagnifyingGlassIcon } from '@/components/ui/icons';
import { useSignOut } from '@/features/auth/use-sign-out';
import { useProjects } from '@/features/projects/api/project-hooks';
import type { Task } from '@/features/tasks/types';
import { useTeams } from '@/features/workspaces/api/workspace-hooks';
import { useSidebarStore } from '@/stores/sidebar-store';
import { switchTheme } from '@/lib/theme-transition';
import { useWorkspaceStore } from '@/stores/workspace-store';

/** Typing in a field must never trigger a one-key shortcut. */
export const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** The board listens for this to open its new task dialog. */
export const NEW_TASK_EVENT = 'zenith:new-task';

const groupClass =
  '[&_[cmdk-group-heading]]:border-t [&_[cmdk-group-heading]]:border-ink [&_[cmdk-group-heading]]:px-4 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted';
const itemClass =
  'flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-[15px] data-[selected=true]:bg-accent data-[selected=true]:text-accent-ink';

export const Kbd = ({ children }: Readonly<{ children: string }>) => (
  <kbd className="border border-current px-1.5 py-px font-sans text-xs font-semibold">
    {children}
  </kbd>
);

export function CommandMenu() {
  const open = useSidebarStore((state) => state.commandOpen);
  const setOpen = useSidebarStore((state) => state.setCommandOpen);
  const shortcutsOpen = useSidebarStore((state) => state.shortcutsOpen);
  const setShortcutsOpen = useSidebarStore((state) => state.setShortcutsOpen);
  const toggleSidebar = useSidebarStore((state) => state.toggleSidebar);
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const workspaceId = useWorkspaceStore((state) => state.currentWorkspaceId);
  const allProjects = useProjects(workspaceId).data ?? [];
  const projects = allProjects.filter((item) => item.status === 'active');
  const teams = useTeams(workspaceId).data ?? [];
  const signOut = useSignOut();
  const [openedTasks, setTasks] = useState<Task[]>([]);
  // A board opened earlier may be for a team this person has left since.
  const tasks = openedTasks.filter((task) =>
    allProjects.some((project) => project.id === task.projectId),
  );
  const onBoard = /^\/dashboard\/projects\/[^/]+$/.test(pathname);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen(!useSidebarStore.getState().commandOpen);
      } else if (event.key.toLowerCase() === 'b' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      } else if (event.key === '?' && !isTyping(event.target)) {
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen, setShortcutsOpen, toggleSidebar]);

  // The cards of every board opened this visit, read when the menu opens.
  useEffect(() => {
    if (!open) return;
    setTasks(
      queryClient
        .getQueriesData<Task[]>({
          // The boards' own lists, as `taskKeys.byBoard` names them, and not their archived cards.
          predicate: ({ queryKey }) =>
            queryKey[0] === 'boards' && queryKey[2] === 'tasks' && queryKey.length === 3,
        })
        .flatMap(([, data]) => data ?? []),
    );
  }, [open, queryClient]);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };
  const go = (href: string) => run(() => router.push(href));
  const projectKey = (projectId: string) =>
    projects.find((project) => project.id === projectId)?.key ?? '';

  return (
    <>
      <RadixDialog.Root open={open} onOpenChange={setOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
          <RadixDialog.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-[12vh] z-50 w-[calc(100%-2rem)] max-w-[660px] -translate-x-1/2 border-[3px] border-ink bg-surface text-ink outline-none"
          >
            <RadixDialog.Title className="sr-only">Search</RadixDialog.Title>
            <Command label="Search Zenith" loop>
              <div className="flex items-center gap-3 border-b-[3px] border-ink px-4">
                <MagnifyingGlassIcon className="size-5 shrink-0" />
                <Command.Input
                  autoFocus
                  placeholder="Search cards, projects, teams and actions"
                  className="h-14 w-full bg-transparent text-lg outline-none placeholder:text-muted"
                />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="app-scrollbar max-h-[60vh] overflow-y-auto pb-2">
                <Command.Empty className="px-4 py-6 text-[15px] text-muted">
                  Nothing matches that.
                </Command.Empty>
                {tasks.length > 0 ? (
                  <Command.Group heading="Cards" className={groupClass}>
                    {tasks.map((task) => (
                      <Command.Item
                        key={task.id}
                        value={`card ${task.title} ${task.id}`}
                        onSelect={() =>
                          go(`/dashboard/projects/${task.projectId}?taskId=${task.id}`)
                        }
                        className={itemClass}
                      >
                        <span className="truncate">{task.title}</span>
                        <span className="text-xs font-semibold">{projectKey(task.projectId)}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : null}
                <Command.Group heading="Projects" className={groupClass}>
                  {projects.map((project) => (
                    <Command.Item
                      key={project.id}
                      value={`project ${project.name} ${project.key}`}
                      onSelect={() => go(`/dashboard/projects/${project.id}`)}
                      className={itemClass}
                    >
                      <span className="truncate">{project.name}</span>
                      <span className="text-xs font-semibold">{project.key}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                {teams.length > 0 ? (
                  <Command.Group heading="Teams" className={groupClass}>
                    {teams.map((team) => (
                      <Command.Item
                        key={team.id}
                        value={`team ${team.name} ${team.id}`}
                        onSelect={() => go(`/dashboard/teams/${team.id}`)}
                        className={itemClass}
                      >
                        <span className="truncate">{team.name}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : null}
                <Command.Group heading="Actions" className={groupClass}>
                  {onBoard ? (
                    <Command.Item
                      onSelect={() => run(() => window.dispatchEvent(new Event(NEW_TASK_EVENT)))}
                      className={itemClass}
                    >
                      New task <Kbd>N</Kbd>
                    </Command.Item>
                  ) : null}
                  <Command.Item onSelect={() => go('/dashboard/my-work')} className={itemClass}>
                    My work
                  </Command.Item>
                  <Command.Item onSelect={() => go('/dashboard/projects')} className={itemClass}>
                    All projects
                  </Command.Item>
                  <Command.Item onSelect={() => go('/dashboard/teams')} className={itemClass}>
                    All teams
                  </Command.Item>
                  <Command.Item
                    onSelect={() => go('/dashboard/workspace/members')}
                    className={itemClass}
                  >
                    Members and invites
                  </Command.Item>
                  <Command.Item
                    onSelect={() => go('/dashboard/workspace/settings')}
                    className={itemClass}
                  >
                    Workspace settings
                  </Command.Item>
                  {onBoard ? (
                    <Command.Item onSelect={() => go(`${pathname}/archived`)} className={itemClass}>
                      Archived cards
                    </Command.Item>
                  ) : null}
                  <Command.Item onSelect={() => go('/dashboard/account')} className={itemClass}>
                    Your account
                  </Command.Item>
                  <Command.Item
                    onSelect={() => {
                      const next = document.documentElement.classList.contains('dark')
                        ? 'light'
                        : 'dark';
                      // After the menu has closed, so it is not in the before picture.
                      run(() => requestAnimationFrame(() => switchTheme(next)));
                    }}
                    className={itemClass}
                  >
                    Switch theme
                  </Command.Item>
                  <Command.Item onSelect={() => run(toggleSidebar)} className={itemClass}>
                    Hide or show the sidebar <Kbd>Ctrl B</Kbd>
                  </Command.Item>
                  <Command.Item
                    onSelect={() => run(() => setShortcutsOpen(true))}
                    className={itemClass}
                  >
                    Keyboard shortcuts <Kbd>?</Kbd>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => signOut.mutate())} className={itemClass}>
                    Sign out
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
      <Dialog
        open={shortcutsOpen}
        title="Keyboard shortcuts"
        onClose={() => setShortcutsOpen(false)}
        className="max-w-2xl"
      >
        {[
          {
            heading: 'Anywhere',
            keys: [
              ['Search cards, projects, teams and actions', 'Ctrl K'],
              ['Hide or show the sidebar', 'Ctrl B'],
              ['Show this list', '?'],
              ['Close a panel or dialog', 'Esc'],
            ],
          },
          { heading: 'On a board', keys: [['New task in the first column', 'N']] },
        ].map((group) => (
          <section key={group.heading}>
            <h3 className="border-t-[3px] border-ink pt-2 text-sm font-semibold">
              {group.heading}
            </h3>
            <dl>
              {group.keys.map(([what, keys]) => (
                <div key={what} className="flex justify-between gap-4 border-b border-soft py-2.5">
                  <dt className="text-[15px]">{what}</dt>
                  <dd>
                    <Kbd>{keys ?? ''}</Kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-sm text-muted">On a Mac, use Cmd instead of Ctrl.</p>
      </Dialog>
    </>
  );
}
