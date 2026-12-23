import type { Request, RequestHandler } from 'express';
import type { CorsOptions } from 'cors';
import { env } from '../config/env.js';
import { ForbiddenError } from '../utils/app-error.js';
import { sendError } from '../utils/api-response.js';

/**
 * The visitor's own address. On Render, request.ip is one of Render's proxies, so every visitor
 * would share one limit. Cloudflare, which fronts Render, sets this header itself and replaces
 * any copy a visitor sends.
 */
export const clientIp = (request: Request): string =>
  (env.RENDER && request.get('cf-connecting-ip')) ||
  request.ip ||
  request.socket.remoteAddress ||
  'unknown';

/** Counts hits per key in a fixed window. Returns 0 when allowed, or the seconds left to wait. */
export const createLimiter = (max: number, windowMs: number): ((key: string) => number) => {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (key) => {
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      // ponytail: in-memory and per instance; move to a shared store before running several.
      if (buckets.size > 10_000)
        for (const [old, { resetAt }] of buckets) if (resetAt <= now) buckets.delete(old);
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return 0;
    }
    if (bucket.count >= max) return Math.ceil((bucket.resetAt - now) / 1000);
    bucket.count += 1;
    return 0;
  };
};

export const rateLimit = (
  max: number,
  windowMs: number,
  keyOf: (request: Request) => string = clientIp,
): RequestHandler => {
  const secondsToWait = createLimiter(max, windowMs);
  return (request, response, next) => {
    const wait = secondsToWait(keyOf(request));
    if (!wait) {
      next();
      return;
    }
    response.set('Retry-After', String(wait));
    sendError(response, 429, 'Too many requests. Wait a little and try again.');
  };
};

export const preventHttpParameterPollution: RequestHandler = (request, _response, next) => {
  for (const [key, value] of Object.entries(request.query)) {
    if (Array.isArray(value)) request.query[key] = value.at(-1);
  }
  next();
};

export const allowedOrigins = new Set(
  (env.CORS_ORIGINS ?? env.CLIENT_URL)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

export const isAllowedOrigin = (origin?: string): boolean => !origin || allowedOrigins.has(origin);

export const corsOptions: CorsOptions = {
  credentials: true,
  // Browsers ask permission before almost every call to another domain. Let them remember the
  // answer for 2 hours (Chrome's limit), which saves a round trip per request.
  maxAge: 7200,
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }
    callback(new ForbiddenError('Origin is not allowed by CORS'));
  },
};
