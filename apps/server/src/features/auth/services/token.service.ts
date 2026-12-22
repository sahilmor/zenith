import { randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../../config/env.js';
import type { JwtPayload } from '../../../types/auth.js';

const signToken = (payload: JwtPayload, secret: string, expiresIn: string): string =>
  jwt.sign(payload, secret, { expiresIn: expiresIn as NonNullable<SignOptions['expiresIn']> });

export class TokenService {
  public generateAccessToken(payload: JwtPayload): string {
    return signToken(payload, env.JWT_SECRET, env.ACCESS_TOKEN_EXPIRES_IN);
  }
  public generateRefreshToken(payload: JwtPayload): string {
    // A unique id, so two tokens made in the same second never collide.
    return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.REFRESH_TOKEN_EXPIRES_IN as NonNullable<SignOptions['expiresIn']>,
      jwtid: randomUUID(),
    });
  }
  public verifyAccessToken(token: string): JwtPayload {
    return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
  }
  public verifyRefreshToken(token: string): JwtPayload {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
  }
  public getExpiry(token: string): Date {
    const decoded = jwt.decode(token) as { exp?: number } | null;
    if (!decoded?.exp) throw new Error('Token has no expiry claim');
    return new Date(decoded.exp * 1000);
  }
}
