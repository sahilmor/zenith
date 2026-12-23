import { expect, it } from 'vitest';
import { cleanUrl } from './clean-url';

it('drops tokens, search text and ids before an address leaves the browser', () => {
  const base = 'https://www.zenithtasks.space';
  expect(cleanUrl(`${base}/reset-password?token=secret`)).toBe(`${base}/reset-password`);
  expect(cleanUrl(`${base}/dashboard/projects/6b2abb2c31fa98efb7985468?card=WEB-1#x`)).toBe(
    `${base}/dashboard/projects/[id]`,
  );
  expect(cleanUrl(`${base}/`)).toBe(`${base}/`);
});
