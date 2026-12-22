import type { RequestHandler } from 'express';
import { env } from '../../../config/env.js';
import { BadRequestError, UnauthorizedError } from '../../../utils/app-error.js';
import { sendSuccess } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';
import { AuthService } from '../services/auth.service.js';

const refreshCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? ('none' as const) : ('lax' as const),
  path: '/api/auth/refresh',
  ...(env.REFRESH_COOKIE_DOMAIN ? { domain: env.REFRESH_COOKIE_DOMAIN } : {}),
};
const authService = new AuthService();

export const signup: RequestHandler = asyncHandler(async (request, response) => {
  const result = await authService.signup(request.body);
  response.cookie('refreshToken', result.refreshToken, refreshCookieOptions);
  sendSuccess(response, 201, 'Signup successful', result);
});

export const login: RequestHandler = asyncHandler(async (request, response) => {
  const result = await authService.login(request.body);
  response.cookie('refreshToken', result.refreshToken, refreshCookieOptions);
  sendSuccess(response, 200, 'Login successful', result);
});

export const logout: RequestHandler = asyncHandler(async (request, response) => {
  const token = request.body?.refreshToken ?? request.cookies?.refreshToken;
  await authService.logout(typeof token === 'string' ? token : undefined);
  response.clearCookie('refreshToken', refreshCookieOptions);
  sendSuccess(response, 200, 'Logout successful');
});

export const refreshToken: RequestHandler = asyncHandler(async (request, response) => {
  const token = request.body?.refreshToken ?? request.cookies?.refreshToken;
  if (typeof token !== 'string') throw new BadRequestError('Refresh token is required');
  const result = await authService.refresh(token);
  response.cookie('refreshToken', result.refreshToken, refreshCookieOptions);
  sendSuccess(response, 200, 'Token refreshed', result);
});

export const forgotPassword: RequestHandler = asyncHandler(async (request, response) => {
  await authService.forgotPassword(request.body);
  sendSuccess(response, 200, 'If an account exists, a reset link has been sent');
});

export const resetPassword: RequestHandler = asyncHandler(async (request, response) => {
  await authService.resetPassword(request.body);
  sendSuccess(response, 200, 'Password reset successful');
});

export const verifyEmail: RequestHandler = asyncHandler(async (request, response) => {
  const result = await authService.verifyEmail(request.body);
  response.cookie('refreshToken', result.refreshToken, refreshCookieOptions);
  sendSuccess(response, 200, 'Email verified', result);
});

export const resendVerification: RequestHandler = asyncHandler(async (request, response) => {
  await authService.resendVerification(request.body);
  sendSuccess(response, 200, 'If verification is required, a new link has been sent');
});

const userId = (request: Parameters<RequestHandler>[0]): string => {
  if (!request.user) throw new UnauthorizedError('Authentication required');
  return request.user.id;
};

export const updateAccount: RequestHandler = asyncHandler(async (request, response) => {
  const user = await authService.updateAccount(userId(request), request.body);
  sendSuccess(response, 200, 'Account updated', user);
});

export const changePassword: RequestHandler = asyncHandler(async (request, response) => {
  const result = await authService.changePassword(userId(request), request.body);
  response.cookie('refreshToken', result.refreshToken, refreshCookieOptions);
  sendSuccess(response, 200, 'Password changed', result);
});
