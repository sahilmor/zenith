import crypto from 'node:crypto';
import type { EmailKind } from '@pm/types';
import { env } from '../../../config/env.js';
import { captureError } from '../../../error-tracking.js';
import { EmailService, type EmailSender } from '../../../services/email.service.js';
import { createLimiter } from '../../../middleware/security.middleware.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from '../../../utils/app-error.js';
import { logger } from '../../../utils/logger.js';
import { readStopToken } from '../../emails/stop-token.js';
import { PushSubscriptionModel } from '../../notifications/models/push-subscription.model.js';
import { emailKinds, UserModel, type UserDocument } from '../../users/models/user.model.js';
import { RefreshTokenModel } from '../models/refresh-token.model.js';
import { UserRepository } from '../repositories/user.repository.js';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SignupInput,
  UpdateAccountInput,
  VerifyEmailInput,
} from '../validation/auth.validation.js';
import { TokenService } from './token.service.js';

interface AuthResult {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

interface SafeUser {
  id: string;
  name: string;
  email: string;
  avatar: string | null | undefined;
  role: string;
  isVerified: boolean;
  provider: string;
  emails: EmailKind[];
  createdAt: Date;
  updatedAt: Date;
}

export class AuthService {
  // Per address and kind of email, so nobody can flood an inbox or use up the day's emails on it.
  private readonly emailLimit = createLimiter(3, 60 * 60 * 1000);

  public constructor(
    private readonly users = new UserRepository(),
    private readonly tokens = new TokenService(),
    private readonly email: EmailSender = new EmailService(),
  ) {}

  public async signup(input: SignupInput): Promise<AuthResult> {
    const existingUser = await this.users.findByEmail(input.email);
    if (existingUser) throw new ConflictError('Email is already registered');
    const user = await this.users.create({
      ...input,
      // Sent once the address is confirmed. Without that check nobody knows whose address it is.
      emails: env.SKIP_EMAIL_VERIFICATION ? [] : emailKinds,
    });
    if (env.SKIP_EMAIL_VERIFICATION) {
      user.isVerified = true;
      await this.users.save(user);
    } else {
      // A failed email must not fail the signup: the account exists and the email can be resent.
      await this.issueVerificationEmail(user).catch((error: unknown) => {
        captureError(error, { route: 'verification email after signup' });
        logger.error('Verification email failed after signup', {
          userId: user.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
    return this.createAuthResult(user);
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.users.findByEmail(input.email, true);
    if (!user) throw new UnauthorizedError('Invalid email or password');
    const passwordMatches = await user.comparePassword(input.password);
    if (!passwordMatches) throw new UnauthorizedError('Invalid email or password');
    return this.createAuthResult(user);
  }

  public async forgotPassword(input: ForgotPasswordInput): Promise<void> {
    const user = await this.users.findByEmail(input.email);
    // Over the limit looks the same as no account; the link already sent keeps working.
    if (!user || this.emailLimit(`reset ${user.email}`)) return;
    const { hashedToken, plainToken } = this.createSecureToken();
    await this.sendAuthEmail('password_reset', user.email, () =>
      this.email.sendPasswordReset({
        to: user.email,
        name: user.name,
        url: `${env.APP_URL}/reset-password?token=${plainToken}`,
      }),
    );
    // Only once it is sent: when sending fails, the link they already have keeps working.
    user.passwordResetToken = hashedToken;
    user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await this.users.save(user);
  }

  public async resetPassword(input: ResetPasswordInput): Promise<void> {
    const user = await this.users.findByPasswordResetToken(this.hashToken(input.token));
    if (!user) throw new BadRequestError('Password reset link is invalid or expired');
    user.password = input.password;
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    // The link came by email, so the address is theirs.
    user.isVerified = true;
    await this.users.save(user);
    await this.revokeAllRefreshTokens(user.id);
  }

  public async verifyEmail(input: VerifyEmailInput): Promise<AuthResult> {
    const user = await this.users.findByVerificationToken(this.hashToken(input.token));
    if (!user) throw new BadRequestError('Email verification link is invalid or expired');
    user.isVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationExpiresAt = null;
    await this.users.save(user);
    return this.createAuthResult(user);
  }

  /** Returns the account, so a page that still thinks it is unverified can catch up. */
  public async resendVerification(userId: string): Promise<SafeUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedError('User no longer exists');
    if (!user.isVerified) await this.issueVerificationEmail(user);
    return this.toSafeUser(user);
  }

  private async issueVerificationEmail(user: UserDocument): Promise<void> {
    const wait = this.emailLimit(`verify ${user.email}`);
    if (wait)
      throw new AppError(
        `We sent this email 3 times already. Check your spam folder, or try again in ${Math.ceil(wait / 60)} minutes.`,
        429,
      );
    const { hashedToken, plainToken } = this.createSecureToken();
    await this.sendAuthEmail('email_verification', user.email, () =>
      this.email.sendEmailVerification({
        to: user.email,
        name: user.name,
        url: `${env.APP_URL}/verify-email?token=${plainToken}`,
      }),
    );
    user.emailVerificationToken = hashedToken;
    user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await this.users.save(user);
  }

  private createSecureToken(): { plainToken: string; hashedToken: string } {
    const plainToken = crypto.randomBytes(32).toString('hex');
    return { plainToken, hashedToken: this.hashToken(plainToken) };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async sendAuthEmail(
    type: 'email_verification' | 'password_reset',
    _to: string,
    send: () => Promise<void>,
  ): Promise<void> {
    // In production an unconfigured server still lets people sign up; elsewhere the link is logged.
    if (!this.email.isConfigured() && env.NODE_ENV === 'production') {
      logger.warn('Auth email not sent because email service is not configured', { type });
      return;
    }
    await send();
  }

  public async updateAccount(userId: string, input: UpdateAccountInput): Promise<SafeUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedError('User no longer exists');
    user.set(input);
    await this.users.save(user);
    return this.toSafeUser(user);
  }

  /** From the link in an email, so without signing in. */
  public async stopEmails(token: string): Promise<void> {
    const userId = readStopToken(token);
    if (!userId) throw new BadRequestError('This link is not complete');
    await UserModel.updateOne({ _id: userId }, { emails: [] });
  }

  /** Signs every other device out, and returns fresh tokens so this one stays signed in. */
  public async changePassword(userId: string, input: ChangePasswordInput): Promise<AuthResult> {
    const found = await this.users.findById(userId);
    const user = found && (await this.users.findByEmail(found.email, true));
    if (!user) throw new UnauthorizedError('User no longer exists');
    if (!(await user.comparePassword(input.currentPassword)))
      throw new BadRequestError('Current password is wrong');
    user.password = input.newPassword;
    await this.users.save(user);
    await this.revokeAllRefreshTokens(user.id);
    return this.createAuthResult(user);
  }

  public async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = this.tokens.verifyRefreshToken(refreshToken);
    const [user, stored] = await Promise.all([
      this.users.findById(payload.userId),
      RefreshTokenModel.findOne({ tokenHash: this.hashToken(refreshToken) }),
    ]);
    if (!user) throw new UnauthorizedError('User no longer exists');
    if (!stored || stored.revokedAt) throw new UnauthorizedError('Refresh token has been revoked');
    stored.revokedAt = new Date();
    const [result] = await Promise.all([this.createAuthResult(user), stored.save()]);
    return result;
  }

  public async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await RefreshTokenModel.updateOne(
      { tokenHash: this.hashToken(refreshToken), revokedAt: null },
      { revokedAt: new Date() },
    );
  }

  private async revokeAllRefreshTokens(userId: string): Promise<void> {
    await Promise.all([
      RefreshTokenModel.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() }),
      // A device that is signed out shows no notifications either.
      PushSubscriptionModel.deleteMany({ userId }),
    ]);
  }

  private async createAuthResult(user: UserDocument): Promise<AuthResult> {
    const payload = { userId: user.id, email: user.email, role: user.role };
    const refreshToken = this.tokens.generateRefreshToken(payload);
    await RefreshTokenModel.create({
      userId: user.id,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: this.tokens.getExpiry(refreshToken),
    });
    return {
      user: this.toSafeUser(user),
      accessToken: this.tokens.generateAccessToken(payload),
      refreshToken,
    };
  }

  private toSafeUser(user: UserDocument): SafeUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
      isVerified: user.isVerified,
      provider: user.provider,
      emails: user.emails,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
