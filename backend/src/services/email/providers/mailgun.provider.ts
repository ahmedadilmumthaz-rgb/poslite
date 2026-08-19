// BoliFlow Email — Mailgun Provider
// Used for system emails: password reset, trial warnings, security alerts

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import { EmailProvider, EmailMessage, EmailSendResult, SystemEmailConfig } from '../types.js';

export class MailgunProvider implements EmailProvider {
  name = 'mailgun';
  private mg: ReturnType<Mailgun['client']>;
  private domain: string;
  private defaultFrom: { name: string; email: string };

  constructor(config: SystemEmailConfig) {
    const mailgun = new Mailgun(FormData);
    this.mg = mailgun.client({
      username: 'api',
      key: config.mailgunApiKey,
    });
    this.domain = config.mailgunDomain;
    this.defaultFrom = {
      name: config.defaultFromName,
      email: config.defaultFromEmail,
    };
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    try {
      const from = message.from?.email
        ? `${message.from.name || ''} <${message.from.email}>`.trim()
        : `${this.defaultFrom.name} <${this.defaultFrom.email}>`;

      const result = await this.mg.messages.create(this.domain, {
        from,
        to: message.to.map(t => t.email),
        cc: message.cc?.map(c => c.email),
        bcc: message.bcc?.map(b => b.email),
        subject: message.subject,
        html: message.html,
        text: message.text,
        'h:Reply-To': message.replyTo?.email,
      });

      return {
        success: true,
        messageId: result.id,
      };
    } catch (err: any) {
      console.error('[Mailgun] Send failed:', err.message);
      return {
        success: false,
        error: err.message || 'Mailgun send failed',
      };
    }
  }
}
