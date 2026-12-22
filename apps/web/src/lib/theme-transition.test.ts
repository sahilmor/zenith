import { describe, expect, it } from 'vitest';
import { shutterFrames } from './theme-transition';

// Area of a clip-path polygon, in % squared (the whole screen is 100 x 100).
const area = (frame: Keyframe | undefined) => {
  const points = String(frame?.clipPath)
    .slice('polygon('.length, -1)
    .split(', ')
    .map((point) => point.split(' ').map(parseFloat) as [number, number]);
  const twice = points.reduce((sum, [x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length] ?? [0, 0];
    return sum + x1 * y2 - x2 * y1;
  }, 0);
  return Math.abs(twice) / 2;
};

describe('shutterFrames', () => {
  it('starts on the old theme, ends on the new one, with the cobalt gap only in between', () => {
    for (const origin of [0, 5, 11]) {
      const { reveal, cover } = shutterFrames(origin);
      expect(area(reveal[0])).toBeCloseTo(0);
      expect(area(cover[0])).toBeCloseTo(10000);
      expect(area(reveal.at(-1))).toBeCloseTo(10000);
      expect(area(cover.at(-1))).toBeCloseTo(0);
      const middle = reveal.length >> 1;
      const shown = area(reveal[middle]) + area(cover[middle]);
      expect(shown).toBeGreaterThan(0);
      expect(shown).toBeLessThan(10000);
    }
  });
});
