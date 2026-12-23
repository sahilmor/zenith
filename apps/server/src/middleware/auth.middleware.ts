import type { RequestHandler } from 'express';
import type { AuthenticatedUser } from '../types/auth.js';
import { TokenService } from '../features/auth/services/token.service.js';
import { UserRepository } from '../features/auth/repositories/user.repository.js';
import { UnauthorizedError } from '../utils/app-error.js';

const tokens = new TokenService();
const users = new UserRepository();

// Every request asks whether its account still exists, a whole database round trip. Remember the
// answer for a minute. Roles and memberships are never kept here: they are always read fresh.
const rememberMs = 60_000;
const known = new Map<string, Pick<AuthenticatedUser, 'id' | '_id'> & { until: number }>();

const findAccount = async (userId: string): Promise<Pick<AuthenticatedUser, 'id' | '_id'>> => {
  const remembered = known.get(userId);
  if (remembered && remembered.until > Date.now()) return remembered;
  const user = await users.findById(userId);
  if (!user) {
    known.delete(userId);
    throw new UnauthorizedError('User no longer exists');
  }
  if (known.size > 10_000) known.clear();
  const account = { id: user.id as string, _id: user._id, until: Date.now() + rememberMs };
  known.set(userId, account);
  return account;
};

export const verifyToken: RequestHandler = async (request, _response, next) => {
  try {
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
    if (!token) throw new UnauthorizedError('Access token is required');
    const payload = tokens.verifyAccessToken(token);
    const { id, _id } = await findAccount(payload.userId);
    request.user = { ...payload, id, _id };
    next();
  } catch (error) {
    next(error);
  }
};
