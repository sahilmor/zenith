// The real API on an empty in-memory database, for the browser tests. Nothing here is kept.
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../apps/server/package.json', import.meta.url));
const { MongoMemoryServer } = require('mongodb-memory-server') as {
  MongoMemoryServer: {
    create: (options: object) => Promise<{ getUri: (name: string) => string }>;
  };
};
const mongo = await MongoMemoryServer.create({ instance: { port: 27199 } });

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
  SKIP_EMAIL_VERIFICATION: 'true',
  RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
  RESEND_API_KEY: '',
  SMTP_HOST: '',
  SENTRY_DSN: '',
});
// In a variable, so the type check of the tests does not take in the whole server.
const server = '../apps/server/src/index.js';
await import(server);
