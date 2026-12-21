import { describe, expect, it } from 'vitest';
import { completeMention, suggestMentions } from './mentions';

const names = ['Sam Lee', 'Sara', 'Ada'];

describe('mentions', () => {
  it('suggests teammates while a name is being typed', () => {
    expect(suggestMentions('Ask @sa', names)).toEqual(['Sam Lee', 'Sara']);
    expect(suggestMentions('Ask @Sam L', names)).toEqual(['Sam Lee']);
    expect(suggestMentions('Ask @Sam Lee ', names)).toEqual([]);
    expect(suggestMentions('mail me@sara', names)).toEqual([]);
    expect(suggestMentions('no mention', names)).toEqual([]);
  });

  it('completes the name in place', () => {
    expect(completeMention('@Ada and @sa', 'Sara')).toBe('@Ada and @Sara ');
  });
});
