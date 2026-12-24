import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { EmailService } from './email.service.js';

const reset = { to: 'ada@example.com', name: 'Ada', url: 'http://localhost/reset?token=abc' };

describe('EmailService', () => {
  const saved = { ...env };
  const answerWith = (answer: () => Promise<Response>) => {
    Object.assign(env, { RESEND_API_KEY: 're_test_key', EMAIL_FROM: 'Zenith <team@example.com>' });
    const mock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(answer);
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  afterEach(() => {
    Object.assign(env, saved);
    vi.unstubAllGlobals();
  });

  it('sends through Resend, with nothing from a name read as HTML', async () => {
    const mock = answerWith(() => Promise.resolve(new Response('{}')));
    await new EmailService().sendPasswordReset({ ...reset, name: '<b>Ada</b>' });

    const [url, init] = mock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    const body = JSON.parse(String(init?.body)) as Record<string, string>;
    expect(body).toMatchObject({ from: 'Zenith <team@example.com>', to: 'ada@example.com' });
    expect(body.text).toContain(reset.url);
    expect(body.html).toContain(reset.url);
    expect(body.html).not.toContain('<b>Ada');
  });

  it('links every card of an update, and how to stop these emails', async () => {
    const mock = answerWith(() => Promise.resolve(new Response('{}')));
    await new EmailService().sendUpdate({
      to: 'ada@example.com',
      name: 'Ada',
      title: 'Grace assigned you to\n<i>Menu</i>',
      summary: 'You have not read this in Zenith yet.',
      items: [{ text: '<i>Menu</i>', url: 'http://localhost/card?taskId=1' }],
      ctaLabel: 'Open the card',
      ctaUrl: 'http://localhost/card?taskId=1',
      stopUrl: 'http://localhost/stop-emails?token=abc',
    });
    const body = JSON.parse(String(mock.mock.calls[0]?.[1]?.body));
    expect(body.subject).toBe('Grace assigned you to <i>Menu</i>');
    expect(body.headers).toEqual({
      'List-Unsubscribe': '<http://localhost/stop-emails?token=abc>',
    });
    expect(body.text).toContain('Turn these emails off: http://localhost/stop-emails?token=abc');
    expect(body.html).toContain('href="http://localhost/stop-emails?token=abc"');
    expect(body.html).toContain('href="http://localhost/card?taskId=1"');
    expect(body.html).not.toContain('<i>');
  });

  it.each([
    ['is down', () => Promise.reject(new Error('Connection timeout'))],
    ['says no', () => Promise.resolve(new Response('only to owner@example.com', { status: 403 }))],
  ])('fails as a server error without the reason when Resend %s', async (_name, answer) => {
    answerWith(answer);
    await expect(new EmailService().sendPasswordReset(reset)).rejects.toMatchObject({
      statusCode: 502,
      message: 'The email could not be sent. Try again later.',
    });
  });
});
