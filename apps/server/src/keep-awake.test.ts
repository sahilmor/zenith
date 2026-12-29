import { afterEach, expect, it, vi } from 'vitest';
import { env } from './config/env.js';
import { keepAwake } from './keep-awake.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete env.RENDER_EXTERNAL_URL;
});

it('calls its own address in time, also after a call that failed, and only on Render', async () => {
  vi.useFakeTimers();
  const call = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(new Response());
  vi.stubGlobal('fetch', call);
  keepAwake();
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(call).not.toHaveBeenCalled();

  env.RENDER_EXTERNAL_URL = 'https://api.example.test';
  keepAwake();
  await vi.advanceTimersByTimeAsync(14 * 60_000);
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.lastCall?.[0]).toBe('https://api.example.test/health/live');
});
