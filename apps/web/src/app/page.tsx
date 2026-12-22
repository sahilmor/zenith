import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Zenith | A live task board for small teams',
  description:
    'One shared board per project. Drag a task and everyone sees it move. Assign it, date it, discuss it.',
};

const exampleBoard = [
  {
    name: 'Todo',
    color: '#64748b',
    tasks: [
      { title: 'Write the welcome email', person: 'Asha Rao', due: 'Fri' },
      { title: 'Pick photos for the menu', person: 'Leo Marsh', due: null },
    ],
  },
  {
    name: 'In Progress',
    color: '#3b82f6',
    tasks: [{ title: 'Fix sign-up on phones', person: 'Noor Haddad', due: 'Today' }],
  },
  {
    name: 'Done',
    color: '#22c55e',
    tasks: [{ title: 'Book the launch venue', person: 'Leo Marsh', due: null }],
  },
];

const points = [
  {
    title: 'Everyone sees the same board',
    body: 'Move a card and it moves on every open screen. No refreshing, no asking who changed what.',
  },
  {
    title: 'Every task has an owner and a date',
    body: 'Assign teammates, set a due date and a priority, and split bigger work into subtasks.',
  },
  {
    title: 'Talk where the work is',
    body: 'Comment on the task and mention a teammate with @. They get a notification that opens it.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <span className="text-lg font-semibold">Zenith</span>
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="max-w-3xl pb-12 pt-12 md:pt-20">
          <h1 className="text-balance text-4xl font-semibold tracking-tight md:text-6xl">
            One live task board for your whole team
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--app-muted)]">
            Zenith gives each project a single shared board. Drag a task and your teammates see it
            move, so everyone always knows what is happening and who has it.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link href="/signup">
              Create your board
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </section>
        <section
          aria-label="Example board"
          className="grid gap-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 md:grid-cols-3"
        >
          {exampleBoard.map((column) => (
            <div
              key={column.name}
              className="rounded-lg border bg-[var(--app-panel-soft)] p-3"
              style={{ borderColor: column.color }}
            >
              <h2 className="px-1 text-sm font-semibold">{column.name}</h2>
              <ul className="mt-3 space-y-3">
                {column.tasks.map((task) => (
                  <li
                    key={task.title}
                    className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3"
                  >
                    <p className="text-sm font-medium">{task.title}</p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-[var(--app-muted)]">
                      <Avatar name={task.person} className="size-6 text-[10px]" />
                      {task.person}
                      {task.due ? <span className="ml-auto">Due {task.due}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="flex items-center gap-2 px-1 text-sm text-[var(--app-muted)] md:col-span-3">
            <MessageSquare className="size-4 shrink-0" />
            Noor Haddad: “@Leo Marsh can you test this on your phone?”
          </p>
        </section>
        <section className="mt-16 grid gap-10 md:grid-cols-3">
          {points.map((point) => (
            <div key={point.title}>
              <h2 className="text-lg font-semibold">{point.title}</h2>
              <p className="mt-2 leading-7 text-[var(--app-muted)]">{point.body}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
