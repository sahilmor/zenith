import { LabelTag } from '@/components/ui/tag';
import type { Team } from '../types';

/** The names of some teams. Goes by the loaded teams, so one that is gone is left out. */
export function TeamTags({
  teams,
  ids,
}: Readonly<{ teams: readonly Team[] | undefined; ids: readonly string[] }>) {
  const shown = (teams ?? []).filter((team) => ids.includes(team.id));
  return shown.length > 0 ? (
    <span className="flex flex-wrap gap-1">
      {shown.map((team) => (
        <LabelTag key={team.id} name={team.name} />
      ))}
    </span>
  ) : null;
}
