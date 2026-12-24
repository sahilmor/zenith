import { serverEnvSchema } from '@pm/config/env';
import { describe, expect, it } from 'vitest';

describe('server settings', () => {
  const settings = {
    MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
    JWT_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };

  it('refuses to start live while links in emails would point to localhost', () => {
    expect(serverEnvSchema.safeParse(settings).success).toBe(true);
    const live = { ...settings, RENDER: 'true' };
    const refused = serverEnvSchema.safeParse(live);
    expect(refused.error?.issues.map((issue) => issue.path)).toEqual([['APP_URL']]);
    expect(serverEnvSchema.safeParse({ ...live, APP_URL: 'https://example.com' }).success).toBe(
      true,
    );
  });
});
