import { z } from 'zod';
import { emailKinds } from '../../users/models/user.model.js';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/\d/, 'Password must include a number');

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const timeZone = z.string().max(60).refine(isTimeZone, 'Unknown time zone');

export const signupSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().toLowerCase(),
    password: strongPassword,
    // Only for the morning email, so one we don't know must not stop anyone from signing up.
    timeZone: timeZone.catch('UTC'),
  }),
});

export const loginSchema = z.object({
  body: z.object({ email: z.string().trim().email().toLowerCase(), password: z.string().min(1) }),
});

export const refreshTokenSchema = z.object({
  body: z.object({ refreshToken: z.string().min(1).optional() }).optional(),
  cookies: z.object({ refreshToken: z.string().min(1).optional() }).optional(),
});

export const forgotPasswordSchema = z.object({
  body: z.object({ email: z.string().trim().email().toLowerCase() }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(32),
    password: strongPassword,
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({ token: z.string().min(32) }),
});

export const updateAccountSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    emails: z.array(z.enum(emailKinds)).max(3).optional(),
    timeZone: timeZone.optional(),
  }),
});

export const stopEmailsSchema = z.object({
  body: z.object({ token: z.string().regex(/^[a-f\d]{24}\.[a-f\d]{64}$/) }),
});

export const changePasswordSchema = z.object({
  body: z.object({ currentPassword: z.string().min(1), newPassword: strongPassword }),
});

export type SignupInput = z.infer<typeof signupSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>['body'];
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>['body'];
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>['body'];
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>['body'];
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>['body'];
