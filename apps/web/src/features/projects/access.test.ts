import { describe, expect, it } from 'vitest';
import { canSeeProject } from './access';

describe('canSeeProject', () => {
  const inCore = { role: 'manager', teamIds: ['core', 'design'] } as const;

  it('follows the teams of a project, except for owners and admins', () => {
    const member = { ...inCore, teamIds: [...inCore.teamIds] };
    expect(canSeeProject(member, { teamIds: null })).toBe(true);
    expect(canSeeProject(member, { teamIds: ['design'] })).toBe(true);
    expect(canSeeProject(member, { teamIds: ['finance'] })).toBe(false);
    // Its last team was deleted.
    expect(canSeeProject(member, { teamIds: [] })).toBe(false);
    expect(canSeeProject({ role: 'admin', teamIds: [] }, { teamIds: [] })).toBe(true);
    expect(canSeeProject({ role: 'owner', teamIds: [] }, { teamIds: ['finance'] })).toBe(true);
  });
});
