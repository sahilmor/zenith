import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/api/client';
import { readPush } from './push';

vi.mock('@/lib/api/client', () => ({ apiRequest: vi.fn() }));

const serverHas = (publicKey: string | null) =>
  vi.mocked(apiRequest).mockResolvedValue({ publicKey });
const browserCan = (permission: string) => {
  vi.stubGlobal('PushManager', {});
  vi.stubGlobal('Notification', { permission });
};

describe('readPush', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers notifications where they work, and says when the browser blocks them', async () => {
    serverHas('key');
    browserCan('default');
    expect(await readPush()).toEqual({ state: 'off', publicKey: 'key' });
    browserCan('denied');
    expect(await readPush()).toEqual({ state: 'blocked' });
  });

  it('offers nothing without keys, in the Android file, or in a browser without push', async () => {
    serverHas('key');
    expect(await readPush()).toBeNull();
    browserCan('default');
    serverHas(null);
    expect(await readPush()).toBeNull();
    serverHas('key');
    vi.stubGlobal('Capacitor', {});
    expect(await readPush()).toBeNull();
  });
});
