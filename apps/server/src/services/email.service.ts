import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';

interface InvitationEmailInput {
  to: string;
  workspaceName: string;
  invitedByName: string;
  acceptUrl: string;
}

interface AuthEmailInput {
  to: string;
  name: string;
  url: string;
}

export interface UpdateEmailInput {
  to: string;
  name: string;
  title: string;
  summary: string;
  items: DetailLink[];
  ctaLabel: string;
  ctaUrl: string;
  /** Turns these emails off without signing in. */
  stopUrl: string;
}

interface DetailLink {
  text: string;
  url: string;
}

interface EmailMessage {
  to: string;
  headers?: Record<string, string>;
  link: string;
  subject: string;
  text: string;
  html: string;
}

interface TemplateInput {
  title: string;
  preheader: string;
  greeting: string;
  intro?: string;
  details: (string | DetailLink)[];
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  stopUrl?: string;
}

export interface EmailSender {
  sendWorkspaceInvitation(input: InvitationEmailInput): Promise<void>;
  sendEmailVerification(input: AuthEmailInput): Promise<void>;
  sendPasswordReset(input: AuthEmailInput): Promise<void>;
  isConfigured(): boolean;
}

export class EmailService implements EmailSender {
  public async sendWorkspaceInvitation(input: InvitationEmailInput): Promise<void> {
    const email = this.renderTemplate({
      title: `Join ${input.workspaceName} on Zenith`,
      preheader: `${input.invitedByName} invited you to collaborate in ${input.workspaceName}.`,
      greeting: 'Hello',
      intro: `${input.invitedByName} invited you to join ${input.workspaceName} on Zenith.`,
      details: [
        'Zenith is a shared task board that updates live for everyone on the team.',
        'Use this email address to sign in or create an account. The invitation works for seven days.',
      ],
      ctaLabel: 'Accept invitation',
      ctaUrl: input.acceptUrl,
      footerNote: 'If you were not expecting this invitation, you can ignore this email.',
    });
    await this.send({
      to: input.to,
      subject: `Join ${input.workspaceName} on Zenith`,
      link: input.acceptUrl,
      ...email,
    });
  }

  public async sendEmailVerification(input: AuthEmailInput): Promise<void> {
    const email = this.renderTemplate({
      title: 'Verify your Zenith email',
      preheader: 'Confirm your email address to secure your Zenith account.',
      greeting: `Hi ${input.name}`,
      intro:
        'Welcome to Zenith. Please verify your email address to finish setting up your account.',
      details: [
        'After that you can invite people to your workspace, and we know that password resets reach you.',
        'This link works for one day.',
      ],
      ctaLabel: 'Verify email',
      ctaUrl: input.url,
      footerNote: 'If you did not create a Zenith account, you can safely ignore this email.',
    });
    await this.send({
      to: input.to,
      subject: 'Verify your Zenith email',
      link: input.url,
      ...email,
    });
  }

  public async sendPasswordReset(input: AuthEmailInput): Promise<void> {
    const email = this.renderTemplate({
      title: 'Reset your Zenith password',
      preheader: 'Use this secure link to reset your Zenith password.',
      greeting: `Hi ${input.name}`,
      intro: 'We received a request to reset the password for your Zenith account.',
      details: [
        'Click the button below to choose a new password. This link expires in 1 hour.',
        'If you did not request a password reset, no action is needed and your password will stay unchanged.',
      ],
      ctaLabel: 'Reset password',
      ctaUrl: input.url,
      footerNote: 'For your security, never share this email or reset link with anyone.',
    });
    await this.send({
      to: input.to,
      subject: 'Reset your Zenith password',
      link: input.url,
      ...email,
    });
  }

  /** News about someone's cards, for who has these emails on. */
  public async sendUpdate(input: UpdateEmailInput): Promise<void> {
    const email = this.renderTemplate({
      title: input.title,
      preheader: input.summary,
      greeting: `Hi ${input.name}`,
      details: input.items,
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl,
      footerNote: 'You get this email because emails about cards are on in your Zenith account.',
      stopUrl: input.stopUrl,
    });
    await this.send({
      to: input.to,
      // Card titles end up in here, and a subject is one line.
      subject: input.title.replace(/\s+/g, ' ').slice(0, 150),
      link: input.ctaUrl,
      headers: { 'List-Unsubscribe': `<${input.stopUrl}>` },
      ...email,
    });
  }

  public isConfigured(): boolean {
    return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
  }

  private async send({ link, ...message }: EmailMessage): Promise<void> {
    if (!this.isConfigured()) {
      if (env.NODE_ENV === 'production') throw new AppError('Email is not set up yet', 503);
      // Working locally without an email provider: print the link instead of sending it.
      logger.warn('Email not sent, as no provider is set up. Open this link instead.', {
        to: message.to,
        subject: message.subject,
        link,
      });
      return;
    }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        // A slow provider must not leave someone waiting forever.
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: env.EMAIL_FROM, ...message }),
      });
      if (!response.ok)
        throw new Error(`Resend answered ${response.status}: ${await response.text()}`);
    } catch (error) {
      // The reason is for us only: Resend's can name the address that owns the account.
      logger.error('Email could not be sent', {
        reason: error instanceof Error ? error.message : String(error),
      });
      const failure = new AppError('The email could not be sent. Try again later.', 502);
      failure.cause = error;
      throw failure;
    }
  }

  private renderTemplate(input: TemplateInput): Pick<EmailMessage, 'text' | 'html'> {
    const escaped = {
      title: this.escapeHtml(input.title),
      preheader: this.escapeHtml(input.preheader),
      greeting: this.escapeHtml(input.greeting),
      intro: this.escapeHtml(input.intro ?? ''),
      ctaLabel: this.escapeHtml(input.ctaLabel),
      ctaUrl: this.escapeHtml(input.ctaUrl),
      footerNote: this.escapeHtml(input.footerNote),
    };
    const stopHtml = input.stopUrl
      ? ` <a href="${this.escapeHtml(input.stopUrl)}" style="color:#1f3bff;text-decoration:underline;">Turn these emails off</a>`
      : '';
    const details = input.details.map((detail) =>
      typeof detail === 'string'
        ? this.escapeHtml(detail)
        : `<a href="${this.escapeHtml(detail.url)}" style="color:#0a0a0a;font-weight:700;text-decoration:underline;">${this.escapeHtml(detail.text)}</a>`,
    );
    const detailHtml = details
      .map((detail, index) => {
        const margin = index === details.length - 1 ? '0' : '0 0 12px';
        return `<p style="margin:${margin};color:#5c5c57;font-size:14px;line-height:1.7;">${detail}</p>`;
      })
      .join('');
    return {
      text: [
        input.title,
        '',
        input.greeting,
        '',
        ...(input.intro ? [input.intro, ''] : []),
        ...input.details.flatMap((detail) =>
          typeof detail === 'string' ? [detail, ''] : [detail.text, detail.url, ''],
        ),
        `${input.ctaLabel}: ${input.ctaUrl}`,
        '',
        input.footerNote,
        ...(input.stopUrl ? [`Turn these emails off: ${input.stopUrl}`] : []),
        '',
        'Zenith',
      ].join('\n'),
      html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>${escaped.title}</title>
  </head>
  <body style="margin:0;background:#f4f4f1;color:#0a0a0a;font-family:Arial,Helvetica,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escaped.preheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f1;margin:0;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border:2px solid #0a0a0a;">
            <tr>
              <td style="padding:28px 32px;background:#1f3bff;">
                <div style="color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-0.04em;">Zenith</div>
                <h1 style="margin:32px 0 0;color:#ffffff;font-size:32px;line-height:1.1;font-weight:800;letter-spacing:-0.03em;">${escaped.title}</h1>
                <p style="margin:12px 0 0;color:#ffffff;font-size:15px;line-height:1.65;">${escaped.preheader}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0;color:#0a0a0a;font-size:16px;line-height:1.7;font-weight:700;">${escaped.greeting},</p>
                ${escaped.intro ? `<p style="margin:14px 0 0;color:#0a0a0a;font-size:15px;line-height:1.75;">${escaped.intro}</p>` : ''}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;border-top:2px solid #0a0a0a;">
                  <tr>
                    <td style="padding:18px 0 0;">
                      ${detailHtml}
                    </td>
                  </tr>
                </table>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 24px;">
                  <tr>
                    <td style="background:#1f3bff;">
                      <a href="${escaped.ctaUrl}" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;">${escaped.ctaLabel}</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;color:#5c5c57;font-size:13px;line-height:1.7;">If the button does not work, copy and paste this link into your browser:</p>
                <p style="margin:8px 0 0;word-break:break-all;color:#1f3bff;font-size:13px;line-height:1.7;"><a href="${escaped.ctaUrl}" style="color:#1f3bff;text-decoration:underline;">${escaped.ctaUrl}</a></p>
              </td>
            </tr>
            <tr>
              <td style="padding:22px 32px;border-top:2px solid #0a0a0a;">
                <p style="margin:0;color:#5c5c57;font-size:12px;line-height:1.7;">${escaped.footerNote}${stopHtml}</p>
                <p style="margin:12px 0 0;color:#5c5c57;font-size:12px;line-height:1.7;">Sent by Zenith. This is an automated message, so replies are not monitored.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    };
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
