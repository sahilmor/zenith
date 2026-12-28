// The real API on an empty in-memory database, for the browser tests. Nothing here is kept.
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { MongoClient } from 'mongodb';
import { generateVAPIDKeys } from 'web-push';

const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const { MongoMemoryServer } = require('mongodb-memory-server') as {
  MongoMemoryServer: {
    create: (options: object) => Promise<{ getUri: (name: string) => string }>;
  };
};
const mongo = await MongoMemoryServer.create({ instance: { port: 27199 } });

const vapid = generateVAPIDKeys();

// Everything the server can read is set here, so nothing comes from a developer's own .env: with
// that, a test could send real email or touch a real database.
Object.assign(process.env, {
  NODE_ENV: 'production',
  PORT: '4100',
  MONGODB_URI: mongo.getUri('zenith-e2e'),
  JWT_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  CLIENT_URL: 'http://localhost:3100',
  CORS_ORIGINS: 'http://localhost:3100',
  APP_URL: 'http://localhost:3100',
  REFRESH_COOKIE_DOMAIN: '',
  SKIP_EMAIL_VERIFICATION: 'false',
  RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
  RESEND_API_KEY: 'not-a-real-key',
  EMAIL_FROM: 'Zenith <no-reply@example.test>',
  SENTRY_DSN: '',
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
});

// Stands in for Resend: keeps every email in the database, where the tests open its link.
const mailbox = new MongoClient(mongo.getUri('zenith-e2e')).db().collection('sentemails');
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (input !== 'https://api.resend.com/emails') return realFetch(input, init);
  await mailbox.insertOne(JSON.parse(String(init?.body)) as object);
  return new Response('{}', { status: 200 });
};

// In a variable, so the type check of the tests does not take in the whole server.
const server = '../apps/server/src/index.js';
await import(server);

// The server looks for emails to send every 5 minutes. The tests can't wait for that.
const rounds = '../apps/server/src/features/emails/email-rounds.js';
const { sendEmails } = (await import(rounds)) as { sendEmails: () => Promise<void> };
const round = async (): Promise<void> => {
  await sendEmails();
  setTimeout(() => void round(), 500);
};
void round();
