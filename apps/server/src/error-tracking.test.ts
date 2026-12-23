import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { env } from './config/env.js';
import { flushErrors, startErrorTracking } from './error-tracking.js';
import { globalErrorHandler } from './middleware/error.middleware.js';
import { AppError } from './utils/app-error.js';

// A stand-in for Sentry that keeps what it is sent, so we can read exactly what leaves the server.
let sentry: Server;
const sent: string[] = [];

beforeAll(async () => {
  sentry = createServer((incoming, response) => {
    let body = '';
    incoming.on('data', (chunk: Buffer) => (body += chunk.toString()));
    incoming.on('end', () => {
      sent.push(...body.split('\n').filter(Boolean));
      response.end('{}');
    });
  });
  await new Promise<void>((resolve) => sentry.listen(0, resolve));
  env.SENTRY_DSN = `http://key@localhost:${(sentry.address() as AddressInfo).port}/1`;
  startErrorTracking();
});
afterAll(() => {
  delete env.SENTRY_DSN;
  sentry.close();
});

it('reports crashes and failed emails, but not wrong input, passwords or tokens', async () => {
  const app = express();
  app.use(express.json());
  app.post('/crash/:token', (incoming) => {
    const { password } = incoming.body as { password: string };
    throw new Error(`Database went away (${password.length})`);
  });
  app.post('/email', () => {
    throw new AppError('Email could not be sent', 502);
  });
  app.post('/typo', () => {
    throw new AppError('Name is too short', 400);
  });
  app.use(globalErrorHandler);

  await request(app)
    .post('/crash/invite-token-1?q=private-search')
    .set('Authorization', 'Bearer secret-session')
    .send({ password: 'Hunter2-hunter2' })
    .expect(500);
  await request(app).post('/email').expect(502);
  await request(app).post('/typo').expect(400);
  // Junk, as bots send it: the sender's mistake, so no report and no server error.
  const junk = await request(app)
    .post('/typo')
    .set('Content-Type', 'application/json')
    .send('{"password": "Hunter2-hunter2')
    .expect(400);
  expect(junk.text).not.toContain('Hunter2');
  await request(app)
    .post('/typo')
    .send({ text: 'x'.repeat(200_000) })
    .expect(413);
  await request(app).post('/crash/%E0%A4%A').expect(400);
  await flushErrors();

  interface Report {
    exception?: { values: { value: string; stacktrace?: { frames: object[] } }[] };
  }
  const reports = sent
    .map((line) => JSON.parse(line) as Report)
    .filter((report) => report.exception);
  expect(reports.map((report) => report.exception?.values[0]?.value).sort()).toEqual([
    'Database went away (15)',
    'Email could not be sent',
  ]);
  const frames = reports.flatMap((report) => report.exception?.values[0]?.stacktrace?.frames ?? []);
  expect(frames.filter((frame) => 'vars' in frame)).toEqual([]);
  // The frames quote our source code, this test's included, so look at everything around them.
  const data = JSON.stringify(reports, (key, value: unknown) =>
    key === 'stacktrace' ? undefined : value,
  );
  expect(data).toContain('POST /crash/:token');
  for (const secret of ['Hunter2', 'secret-session', 'invite-token-1', 'private-search'])
    expect(data).not.toContain(secret);
});
