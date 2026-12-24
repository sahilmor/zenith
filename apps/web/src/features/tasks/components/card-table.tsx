import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { tableClass, tdClass, thClass } from '@/components/ui/table';
import type { Project } from '@/features/projects/types';
import type { WorkspaceMember } from '@/features/workspaces/types';
import { cn } from '@/lib/utils';
import type { OpenCard } from '../types';
import { DueTag } from './due-tag';
import { PriorityMark } from './priority-mark';
import { cardKey } from './task-card';

interface CardTableProps {
  /** Each with a line above it that says what it is, if it has a title. */
  groups: readonly { title?: string; cards: readonly OpenCard[] }[];
  projects: readonly Project[];
  /** Shows who is on each card. Left out, the list is of one person, and shows the project. */
  members?: readonly WorkspaceMember[];
}

/** Open cards from several boards. Each opens on its own board. */
export function CardTable({ groups, projects, members }: CardTableProps) {
  return (
    <table className={tableClass}>
      <thead>
        <tr>
          <th scope="col" className={cn(thClass, 'w-full')}>
            Card
          </th>
          {members ? null : (
            <th scope="col" className={cn(thClass, 'hidden md:table-cell')}>
              Project
            </th>
          )}
          <th scope="col" className={cn(thClass, 'hidden sm:table-cell')}>
            Column
          </th>
          {members ? (
            <th scope="col" className={thClass}>
              Who
            </th>
          ) : null}
          <th scope="col" className={cn(thClass, 'pr-0')}>
            Due
          </th>
        </tr>
      </thead>
      {groups.map(({ title, cards }) => (
        <tbody key={title ?? 'cards'}>
          {title ? (
            <tr>
              <th
                scope="rowgroup"
                colSpan={4}
                className="border-b border-ink pb-2 pt-7 text-xl font-extrabold tracking-[-0.02em]"
              >
                {title} {cards.length}
              </th>
            </tr>
          ) : null}
          {cards.map((card) => {
            const project = projects.find((item) => item.id === card.projectId);
            const who = members?.filter((member) => card.assigneeIds.includes(member.userId)) ?? [];
            return (
              <tr key={card.id}>
                <td className={tdClass}>
                  <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                    {cardKey(project?.key, card.number)}
                    <PriorityMark priority={card.priority} />
                    <span className="sr-only">{card.priority} priority</span>
                  </span>
                  <Link
                    href={`/dashboard/projects/${card.projectId}?taskId=${card.id}`}
                    className="break-words font-semibold hover:underline"
                  >
                    {card.title}
                  </Link>
                </td>
                {members ? null : (
                  <td className={cn(tdClass, 'hidden whitespace-nowrap md:table-cell')}>
                    {project?.name}
                  </td>
                )}
                <td className={cn(tdClass, 'hidden whitespace-nowrap sm:table-cell')}>
                  {card.columnName}
                </td>
                {members ? (
                  <td className={tdClass}>
                    {who.length > 0 ? (
                      <span className="flex gap-0.5">
                        {who.slice(0, 3).map((member) => (
                          <Avatar
                            key={member.id}
                            name={member.user?.name}
                            src={member.user?.avatar}
                            className="size-6 text-[10px]"
                          />
                        ))}
                      </span>
                    ) : (
                      <span className="text-sm text-muted">Nobody</span>
                    )}
                  </td>
                ) : null}
                <td className={cn(tdClass, 'whitespace-nowrap pr-0 text-sm')}>
                  <DueTag task={card} />
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
