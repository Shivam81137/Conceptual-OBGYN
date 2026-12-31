import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

/**
 * Transactional auth email. Production sends through the Resend HTTP API when
 * RESEND_API_KEY + AUTH_EMAIL_FROM are configured. Without them:
 *   - development/test: the link is logged so the flow can be completed locally;
 *   - production: an error is logged and nothing is sent (endpoints still
 *     answer `{ok:true}` — see AUTHENTICATION.md). Links/tokens are NEVER
 *     logged in production.
 */
export interface AuthMailer {
  sendVerificationEmail(email: string, link: string): Promise<void>;
  sendPasswordResetEmail(email: string, link: string): Promise<void>;
}

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

const verificationContent = (link: string): EmailContent => ({
  subject: 'Verify your Conceptual OBGYN email',
  text: `Welcome to Conceptual OBGYN.\n\nVerify your email address by opening this link (valid for 24 hours):\n${link}\n\nIf you did not create an account, you can ignore this email.`,
  html: `<p>Welcome to Conceptual OBGYN.</p><p><a href="${escapeHtml(link)}">Verify your email address</a> (link valid for 24 hours).</p><p>If you did not create an account, you can ignore this email.</p>`,
});

const passwordResetContent = (link: string): EmailContent => ({
  subject: 'Reset your Conceptual OBGYN password',
  text: `We received a request to reset your Conceptual OBGYN password.\n\nChoose a new password by opening this link (valid for 1 hour):\n${link}\n\nIf you did not request this, you can ignore this email — your password will not change.`,
  html: `<p>We received a request to reset your Conceptual OBGYN password.</p><p><a href="${escapeHtml(link)}">Choose a new password</a> (link valid for 1 hour).</p><p>If you did not request this, you can ignore this email — your password will not change.</p>`,
});

class ResendMailer implements AuthMailer {
  private async send(email: string, content: EmailContent): Promise<void> {
    /* globalThis.fetch at call time so tests can stub it. */
    const response = await globalThis.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY as string}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.AUTH_EMAIL_FROM as string,
        to: [email],
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      /* Status only: provider bodies can echo request data. */
      throw new Error(`Resend email delivery failed with status ${response.status}.`);
    }
  }

  public sendVerificationEmail(email: string, link: string): Promise<void> {
    return this.send(email, verificationContent(link));
  }

  public sendPasswordResetEmail(email: string, link: string): Promise<void> {
    return this.send(email, passwordResetContent(link));
  }
}

class ConsoleMailer implements AuthMailer {
  public async sendVerificationEmail(email: string, link: string): Promise<void> {
    logger.info('auth email (dev console transport): verify email', { email, link });
  }

  public async sendPasswordResetEmail(email: string, link: string): Promise<void> {
    logger.info('auth email (dev console transport): reset password', { email, link });
  }
}

class UnconfiguredProductionMailer implements AuthMailer {
  private warn(kind: string): void {
    logger.error(
      `auth email not sent (${kind}): transactional email is disabled in production — set RESEND_API_KEY + AUTH_EMAIL_FROM and an https APP_URL (see /health auth issues)`,
    );
  }

  public async sendVerificationEmail(): Promise<void> {
    this.warn('verify email');
  }

  public async sendPasswordResetEmail(): Promise<void> {
    this.warn('reset password');
  }
}

export const createAuthMailer = (): AuthMailer => {
  if (env.resendEnabled) return new ResendMailer();
  return env.isProduction ? new UnconfiguredProductionMailer() : new ConsoleMailer();
};

export const authMailer: AuthMailer = createAuthMailer();
