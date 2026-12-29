import { afterEach, expect, it, vi } from 'vitest';
import { GET } from './route';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('knocks until the API is awake, and says so when it stays asleep', async () => {
  vi.useFakeTimers();
  const asleep = () => Promise.resolve(new Response('', { status: 502 }));
  const call = vi
    .fn(asleep)
    .mockImplementationOnce(asleep)
    .mockRejectedValueOnce(new Error('no answer'))
    .mockResolvedValueOnce(new Response('{}'));
  vi.stubGlobal('fetch', call);

  // Two at once share the knocking.
  const woken = Promise.all([GET(), GET()]);
  await vi.advanceTimersByTimeAsync(2_000);
  expect((await woken).map((answer) => answer.status)).toEqual([200, 200]);
  expect(call).toHaveBeenCalledTimes(3);

  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const failed = GET();
  await vi.advanceTimersByTimeAsync(4 * 60_000);
  expect((await failed).status).toBe(503);
});
