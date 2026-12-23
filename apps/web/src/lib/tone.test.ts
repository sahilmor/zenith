import { describe, expect, it } from 'vitest';
import { toneFor } from './tone';

describe('toneFor', () => {
  it('gives a name one colour, however it is typed', () => {
    expect(toneFor('design')).toBe(toneFor(' Design '));
    expect(toneFor('')).toBeDefined();
  });

  it('uses all five colours for everyday labels', () => {
    const labels = [
      'Design',
      'Bug',
      'Marketing',
      'Mobile',
      'Research',
      'Launch',
      'Copy',
      'Finance',
    ];
    expect(new Set(labels.map(toneFor)).size).toBe(5);
  });
});
