import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

const sign = (userId: string): string =>
  createHmac('sha256', env.JWT_SECRET).update(`stop emails ${userId}`).digest('hex');

/** Goes in the link that turns emails off without signing in. It can do nothing else. */
export const createStopToken = (userId: string): string => `${userId}.${sign(userId)}`;

/** Whose token this is, or null if we did not make it. */
export const readStopToken = (token: string): string | null => {
  const [userId = '', signature = ''] = token.split('.');
  const [given, expected] = [Buffer.from(signature), Buffer.from(sign(userId))];
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
};
