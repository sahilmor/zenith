import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { EmailService } from './email.service.js';

describe('EmailService', () => {
  const saved = { ...env };

  afterEach(() => {
    Object.assign(env, saved);
    vi.unstubAllGlobals();
  });

  it('uses the Resend API rather than SMTP when both are set up', async () => {
    Object.assign(env, {
      RESEND_API_KEY: 're_test_key',
      SMTP_HOST: 'smtp.resend.com',
      SMTP_PORT: 465,
      SMTP_USER: 'resend',
      SMTP_PASS: 'smtp-pass',
      SMTP_FROM: 'Zenith <team@example.com>',
    });
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);

    await new EmailService().sendPasswordReset({
      to: 'ada@example.com',
      name: 'Ada',
      url: 'http://localhost:3000/reset-password?token=abc',
    });

    expect(fetchMock).toHaveBeenCalledWith('https://api.resend.com/emails', expect.anything());
  });

  it('reports a failed delivery as a server error, not a bad request', async () => {
    Object.assign(env, { RESEND_API_KEY: 're_test_key', SMTP_FROM: 'Zenith <team@example.com>' });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('Connection timeout'))),
    );

    await expect(
      new EmailService().sendPasswordReset({
        to: 'ada@example.com',
        name: 'Ada',
        url: 'http://localhost:3000/reset-password?token=abc',
      }),
    ).rejects.toMatchObject({ statusCode: 502 });
  });
});
