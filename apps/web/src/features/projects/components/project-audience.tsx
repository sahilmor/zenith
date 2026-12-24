import { CheckList } from '@/components/ui/check-list';
import { Segmented } from '@/components/ui/segmented';
import type { Team } from '@/features/workspaces/types';

interface ProjectAudienceProps {
  teams: readonly Team[];
  /** The teams a project is for, or null for everyone in the workspace. */
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  disabled?: boolean;
}

export function ProjectAudience({ teams, value, onChange, disabled }: ProjectAudienceProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Segmented
        label="Who can see it"
        disabled={disabled}
        value={value ? 'teams' : 'everyone'}
        onChange={(next) => onChange(next === 'teams' ? (value ?? []) : null)}
        options={[
          { value: 'everyone', label: 'Everyone' },
          { value: 'teams', label: 'Only some teams' },
        ]}
      />
      {value && teams.length > 0 ? (
        <CheckList
          label="Teams"
          value={value}
          onChange={onChange}
          disabled={disabled ?? false}
          options={teams.map((team) => ({ value: team.id, label: team.name }))}
        />
      ) : null}
      <p className="text-sm leading-normal text-muted">
        {!value
          ? 'Everyone in this workspace can see it.'
          : value.length > 0
            ? 'Only these teams, and owners and admins, can see it.'
            : 'With no team picked, only owners and admins could see it.'}
      </p>
    </div>
  );
}
