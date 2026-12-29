import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value);
const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalKey = (length: number) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(new RegExp(`^[\\w-]{${length}}$`), 'Not a key made by web-push')
      .optional(),
  );
const emailAddress = z.string().email();
const mailFromAddress = z.string().refine(
  (value) => {
    const trimmed = value.trim();
    const angleMatch = /^(.+?)\s*<([^<>]+)>$/.exec(trimmed);
    return emailAddress.safeParse(angleMatch?.[2] ?? trimmed).success;
  },
  {
    message:
      'Must be an email address or display name with email, e.g. Zenith <no-reply@example.com>',
  },
);
const optionalMailFrom = z.preprocess(emptyToUndefined, mailFromAddress.optional());

export const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    MONGODB_URI: z.string().url(),
    JWT_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    ACCESS_TOKEN_EXPIRES_IN: z.string().min(1).default('15m'),
    REFRESH_TOKEN_EXPIRES_IN: z.string().min(1).default('7d'),
    REFRESH_COOKIE_DOMAIN: optionalString,
    CLIENT_URL: z.string().url().default('http://localhost:3000'),
    CORS_ORIGINS: optionalString,
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(3000),
    RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
    // Sign-in, sign-up and password routes, per address per 15 minutes.
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    // Set by Render itself. Tells us its proxies are in front, so visitor addresses are read right.
    RENDER: optionalString,
    // Set by Render itself too: the server's public address, which it calls to stay awake.
    RENDER_EXTERNAL_URL: optionalString,
    // Resend sends the emails. Without these, development prints the links instead.
    RESEND_API_KEY: optionalString,
    EMAIL_FROM: optionalMailFrom,
    // Push notifications. Without both, they are off and nobody is offered them.
    VAPID_PUBLIC_KEY: optionalKey(87),
    VAPID_PRIVATE_KEY: optionalKey(43),
    // Error tracking. Empty = off.
    SENTRY_DSN: optionalString,
    APP_URL: z.string().url().default('http://localhost:3000'),
    // For demo and test accounts: sign up with any address, no verification email is sent.
    SKIP_EMAIL_VERIFICATION: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  // Every link in an email starts with it, so a forgotten one sends people to their own computer.
  .refine((env) => !env.RENDER || !/\/\/(localhost|127\.0\.0\.1)/.test(env.APP_URL), {
    path: ['APP_URL'],
    message: "Set it to the live site's address, or the links in emails do not work",
  });

export const webEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),
  NEXT_PUBLIC_SOCKET_URL: z.string().url().default('http://localhost:4000'),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type WebEnv = z.infer<typeof webEnvSchema>;
