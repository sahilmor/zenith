import { describe, expect, it } from 'vitest';
import { safeNextPath } from './auth-provider';

describe('safeNextPath', () => {
  it('keeps paths on this site and drops anything else', () => {
    expect(safeNextPath('/invitations/accept?token=abc')).toBe('/invitations/accept?token=abc');
    expect(safeNextPath('//evil.example')).toBe('/dashboard');
    expect(safeNextPath('/\\evil.example')).toBe('/dashboard');
    expect(safeNextPath('https://evil.example')).toBe('/dashboard');
    expect(safeNextPath(null)).toBe('/dashboard');
  });
});
