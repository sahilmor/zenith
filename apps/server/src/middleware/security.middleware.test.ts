import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { clientIp, createLimiter, rateLimit } from './security.middleware.js';

const appWith = (max: number) => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(rateLimit(max, 60_000));
  app.get('/', (incoming, response) => void response.send(clientIp(incoming)));
  return app;
};

describe('rate limits', () => {
  afterEach(() => {
    delete env.RENDER;
    vi.useRealTimers();
  });

  it('blocks after the limit, says how long to wait, and opens again', () => {
    vi.useFakeTimers();
    const secondsToWait = createLimiter(2, 10_000);
    expect([secondsToWait('a'), secondsToWait('a')]).toEqual([0, 0]);
    expect(secondsToWait('a')).toBe(10);
    expect(secondsToWait('b')).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(secondsToWait('a')).toBe(0);
  });

  it('answers 429 with Retry-After', async () => {
    const app = appWith(1);
    await request(app).get('/').expect(200);
    const blocked = await request(app).get('/').expect(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('gives each visitor on Render their own limit, though they share its proxies', async () => {
    env.RENDER = 'true';
    const app = appWith(1);
    const from = (ip: string) =>
      request(app).get('/').set('X-Forwarded-For', '10.0.0.1').set('CF-Connecting-IP', ip);
    await from('203.0.113.1').expect(200, '203.0.113.1');
    await from('203.0.113.2').expect(200, '203.0.113.2');
    await from('203.0.113.1').expect(429);
  });

  it('ignores that header anywhere else, where a visitor could make it up', async () => {
    const app = appWith(1);
    await request(app).get('/').set('CF-Connecting-IP', '203.0.113.1').expect(200);
    await request(app).get('/').set('CF-Connecting-IP', '203.0.113.2').expect(429);
  });
});
