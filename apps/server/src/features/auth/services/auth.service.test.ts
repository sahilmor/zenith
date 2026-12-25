import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { EmailService, type EmailSender } from '../../../services/email.service.js';
import { UserModel } from '../../users/models/user.model.js';
import { AuthService } from './auth.service.js';

const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

class UnconfiguredEmailService implements EmailSender {
  public async sendWorkspaceInvitation(): Promise<void> {
    await Promise.resolve();
  }

  public async sendEmailVerification(): Promise<void> {
    await Promise.resolve();
  }

  public async sendPasswordReset(): Promise<void> {
    await Promise.resolve();
  }

  public isConfigured(): boolean {
    return false;
  }
}

class FailingEmailService extends UnconfiguredEmailService {
  public override async sendEmailVerification(): Promise<void> {
    await Promise.reject(new Error('You can only send testing emails to your own address'));
  }

  public override isConfigured(): boolean {
    return true;
  }
}

/** Asking for a reset is answered before its code is stored, so this waits for the code. */
const userWithResetCode = () =>
  vi.waitFor(async () => {
    const found = await UserModel.findOne({ passwordResetToken: { $ne: null } }).select(
      '+passwordResetToken +passwordResetExpiresAt',
    );
    if (!found) throw new Error('No reset code yet');
    return found;
  });

describe('Authentication flows', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  afterEach(async () => {
    await Promise.all(
      Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
    );
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });

  it('validates password strength during signup', async () => {
    await request(createApp())
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'password' })
      .expect(400);
  });

  it('signs up, logs in, refreshes, and hides password hashes', async () => {
    const app = createApp();
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);

    expect(signup.body.data.user.email).toBe('ada@example.com');
    expect(signup.body.data.user.password).toBeUndefined();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'Password1' })
      .expect(200);

    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken })
      .expect(200);
  });

  it('turns the emails about cards on for who signs up, in their own time zone', async () => {
    const signup = (email: string, timeZone?: string) =>
      request(createApp())
        .post('/api/auth/signup')
        .send({ name: 'Ada', email, password: 'Password1', timeZone })
        .expect(201);
    const { body } = await signup('ada@example.com', 'Asia/Kolkata');
    expect(body.data.user.emails).toEqual(['assigned', 'mentioned', 'daily']);
    // A time zone we don't know is no reason to turn someone away.
    await signup('grace@example.com', 'Mars/Base');
    await signup('joan@example.com');
    expect((await UserModel.distinct('timeZone')).sort()).toEqual(['Asia/Kolkata', 'UTC']);
  });

  it('handles forgot password and reset password with a valid token', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);

    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'ada@example.com' })
      .expect(200);

    const user = await userWithResetCode();
    const resetToken = 'reset-token-with-production-length-123';
    user.passwordResetToken = hashToken(resetToken);
    user.passwordResetExpiresAt = new Date(Date.now() + 60_000);
    await user.save();

    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetToken, password: 'NewPassword1' })
      .expect(200);

    await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'NewPassword1' })
      .expect(200);
    // The reset link came by email, which also proves the address.
    expect((await UserModel.findById(user._id))?.isVerified).toBe(true);
  });

  it('sends at most 3 emails of a kind to one address in an hour', async () => {
    await UserModel.create({ name: 'Ada', email: 'ada@example.com', password: 'Password1' });
    const email = new UnconfiguredEmailService();
    email.isConfigured = () => true;
    const reset = vi.spyOn(email, 'sendPasswordReset');
    const verify = vi.spyOn(email, 'sendEmailVerification');
    const service = new AuthService(undefined, undefined, email);
    for (let i = 0; i < 5; i += 1) await service.forgotPassword({ email: 'ada@example.com' });
    expect(reset).toHaveBeenCalledTimes(3);

    const { user } = await service.signup({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password1',
      timeZone: 'UTC',
    });
    await service.resendVerification(user.id);
    await service.resendVerification(user.id);
    await expect(service.resendVerification(user.id)).rejects.toMatchObject({ statusCode: 429 });
    expect(verify).toHaveBeenCalledTimes(3);
  });

  it('keeps the link someone already has when a new one cannot be sent', async () => {
    await UserModel.create({ name: 'Ada', email: 'ada@example.com', password: 'Password1' });
    const email = new UnconfiguredEmailService();
    email.isConfigured = () => true;
    const send = vi.spyOn(email, 'sendPasswordReset');
    const service = new AuthService(undefined, undefined, email);
    const token = async () =>
      (await UserModel.findOne().select('+passwordResetToken'))?.passwordResetToken;
    await service.forgotPassword({ email: 'ada@example.com' });
    const first = await token();
    expect(first).toBeTruthy();

    send.mockRejectedValueOnce(new Error('Provider is down'));
    await expect(service.forgotPassword({ email: 'ada@example.com' })).rejects.toThrow('down');
    expect(await token()).toBe(first);
  });

  it('answers forgot password the same for everyone, also when the email fails', async () => {
    await UserModel.create({ name: 'Ada', email: 'ada@example.com', password: 'Password1' });
    const send = vi
      .spyOn(EmailService.prototype, 'sendPasswordReset')
      .mockRejectedValue(new Error('Provider is down'));
    vi.spyOn(EmailService.prototype, 'isConfigured').mockReturnValue(true);
    try {
      const app = createApp();
      const ask = (email: string) => request(app).post('/api/auth/forgot-password').send({ email });
      const known = await ask('ada@example.com');
      const unknown = await ask('nobody@example.com');
      expect(known.status).toBe(200);
      expect(known.text).toBe(unknown.text);
      await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('still signs up when the verification email cannot be sent', async () => {
    const service = new AuthService(undefined, undefined, new FailingEmailService());

    const result = await service.signup({
      name: 'Ada',
      email: 'ada@fake.test',
      password: 'Password1',
      timeZone: 'UTC',
    });

    expect(result.user.isVerified).toBe(false);
    expect(await UserModel.countDocuments({ email: 'ada@fake.test' })).toBe(1);
  });

  it('marks demo accounts verified and sends nothing when verification is skipped', async () => {
    env.SKIP_EMAIL_VERIFICATION = true;
    try {
      const service = new AuthService(undefined, undefined, new FailingEmailService());
      const result = await service.signup({
        name: 'Demo',
        email: 'demo@fake.test',
        password: 'Password1',
        timeZone: 'UTC',
      });
      expect(result.user.isVerified).toBe(true);
      // Nobody has checked whose address it is.
      expect(result.user.emails).toEqual([]);
    } finally {
      env.SKIP_EMAIL_VERIFICATION = false;
    }
  });

  it('sends a new link to an unverified account only, and tells the page either way', async () => {
    const sent: string[] = [];
    class RecordingEmailService extends UnconfiguredEmailService {
      public override async sendEmailVerification(input?: { to: string }): Promise<void> {
        await Promise.resolve(sent.push(input?.to ?? ''));
      }
      public override isConfigured(): boolean {
        return true;
      }
    }
    const service = new AuthService(undefined, undefined, new RecordingEmailService());
    const { user } = await service.signup({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'Password1',
      timeZone: 'UTC',
    });
    expect((await service.resendVerification(user.id)).isVerified).toBe(false);
    expect(sent).toEqual(['ada@example.com', 'ada@example.com']);

    await UserModel.updateOne({ _id: user.id }, { isVerified: true });
    expect((await service.resendVerification(user.id)).isVerified).toBe(true);
    expect(sent).toHaveLength(2);
  });

  it('does not block password reset when email is not configured', async () => {
    const previousNodeEnv = env.NODE_ENV;
    env.NODE_ENV = 'development';
    try {
      await UserModel.create({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'Password1',
      });
      const service = new AuthService(undefined, undefined, new UnconfiguredEmailService());

      await expect(service.forgotPassword({ email: 'ada@example.com' })).resolves.toBeUndefined();
    } finally {
      env.NODE_ENV = previousNodeEnv;
    }
  });

  it('renames the account and changes the password, signing other devices out', async () => {
    const app = createApp();
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);
    const auth = { Authorization: `Bearer ${signup.body.data.accessToken as string}` };
    const other = signup.body.data.refreshToken as string;

    const renamed = await request(app).patch('/api/auth/me').set(auth).send({ name: 'Ada K' });
    expect(renamed.body.data.name).toBe('Ada K');

    await request(app)
      .post('/api/auth/change-password')
      .set(auth)
      .send({ currentPassword: 'wrong', newPassword: 'Password2' })
      .expect(400);
    const changed = await request(app)
      .post('/api/auth/change-password')
      .set(auth)
      .send({ currentPassword: 'Password1', newPassword: 'Password2' })
      .expect(200);
    expect(changed.body.data.accessToken).toBeTruthy();

    await request(app).post('/api/auth/refresh').send({ refreshToken: other }).expect(401);
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'Password2' })
      .expect(200);
  });

  it('revokes the refresh token on logout so it cannot be reused', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'Password1' })
      .expect(200);
    const refreshToken = login.body.data.refreshToken as string;

    await request(app).post('/api/auth/logout').send({ refreshToken }).expect(200);

    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('rejects reusing a refresh token after it has already been rotated', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'Password1' })
      .expect(200);
    const refreshToken = login.body.data.refreshToken as string;

    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('revokes all outstanding refresh tokens when the password is reset', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'Password1' })
      .expect(200);
    const refreshTokenBeforeReset = login.body.data.refreshToken as string;

    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'ada@example.com' })
      .expect(200);
    const user = await userWithResetCode();
    const resetToken = 'reset-token-with-production-length-123';
    user.passwordResetToken = hashToken(resetToken);
    user.passwordResetExpiresAt = new Date(Date.now() + 60_000);
    await user.save();

    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetToken, password: 'NewPassword1' })
      .expect(200);

    await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshTokenBeforeReset })
      .expect(401);
  });

  it('verifies email with a valid token', async () => {
    const app = createApp();
    await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'Password1' })
      .expect(201);
    const user = await UserModel.findOne({ email: 'ada@example.com' }).select(
      '+emailVerificationToken +emailVerificationExpiresAt',
    );
    if (!user) throw new Error('Expected user');
    const verifyToken = 'verify-token-with-production-length-123';
    user.emailVerificationToken = hashToken(verifyToken);
    user.emailVerificationExpiresAt = new Date(Date.now() + 60_000);
    await user.save();

    const verified = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken })
      .expect(200);

    expect(verified.body.data.user.isVerified).toBe(true);
  });
});
