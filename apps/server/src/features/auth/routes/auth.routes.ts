import { Router } from 'express';
import { env } from '../../../config/env.js';
import { rateLimit } from '../../../middleware/security.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { verifyToken } from '../../../middleware/auth.middleware.js';
import {
  changePassword,
  forgotPassword,
  login,
  logout,
  refreshToken,
  resendVerification,
  resetPassword,
  signup,
  stopEmails,
  updateAccount,
  verifyEmail,
} from '../controllers/auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  signupSchema,
  stopEmailsSchema,
  updateAccountSchema,
  verifyEmailSchema,
} from '../validation/auth.validation.js';

export const authRouter = Router();
// Stricter than the global limit, against password guessing and email spam.
const credentialLimit = rateLimit(env.AUTH_RATE_LIMIT_MAX, 15 * 60 * 1000);
// These send email to whoever is named, and there are only so many emails a day.
const emailLimit = rateLimit(Math.ceil(env.AUTH_RATE_LIMIT_MAX / 3), 60 * 60 * 1000);
// Each open tab refreshes about once per 15 minutes, so this only stops guessing.
const refreshLimit = rateLimit(env.AUTH_RATE_LIMIT_MAX * 10, 15 * 60 * 1000);

authRouter.post('/signup', credentialLimit, validate(signupSchema), emailLimit, signup);
authRouter.post('/login', credentialLimit, validate(loginSchema), login);
authRouter.post('/logout', logout);
authRouter.post('/refresh', refreshLimit, validate(refreshTokenSchema), refreshToken);
authRouter.post(
  '/forgot-password',
  credentialLimit,
  validate(forgotPasswordSchema),
  emailLimit,
  forgotPassword,
);
authRouter.post('/reset-password', credentialLimit, validate(resetPasswordSchema), resetPassword);
authRouter.post('/verify-email', credentialLimit, validate(verifyEmailSchema), verifyEmail);
authRouter.post('/stop-emails', credentialLimit, validate(stopEmailsSchema), stopEmails);
authRouter.post('/resend-verification', verifyToken, credentialLimit, resendVerification);
authRouter.patch('/me', verifyToken, validate(updateAccountSchema), updateAccount);
authRouter.post(
  '/change-password',
  verifyToken,
  credentialLimit,
  validate(changePasswordSchema),
  changePassword,
);
