import { Router } from 'express';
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
  updateAccount,
  verifyEmail,
} from '../controllers/auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signupSchema,
  updateAccountSchema,
  verifyEmailSchema,
} from '../validation/auth.validation.js';

export const authRouter = Router();
// Stricter than the global limit, against password guessing and email spam.
const credentialLimit = rateLimit(30, 15 * 60 * 1000);

authRouter.post('/signup', credentialLimit, validate(signupSchema), signup);
authRouter.post('/login', credentialLimit, validate(loginSchema), login);
authRouter.post('/logout', logout);
authRouter.post('/refresh', validate(refreshTokenSchema), refreshToken);
authRouter.post(
  '/forgot-password',
  credentialLimit,
  validate(forgotPasswordSchema),
  forgotPassword,
);
authRouter.post('/reset-password', credentialLimit, validate(resetPasswordSchema), resetPassword);
authRouter.post('/verify-email', credentialLimit, validate(verifyEmailSchema), verifyEmail);
authRouter.post(
  '/resend-verification',
  credentialLimit,
  validate(resendVerificationSchema),
  resendVerification,
);
authRouter.patch('/me', verifyToken, validate(updateAccountSchema), updateAccount);
authRouter.post(
  '/change-password',
  verifyToken,
  credentialLimit,
  validate(changePasswordSchema),
  changePassword,
);
