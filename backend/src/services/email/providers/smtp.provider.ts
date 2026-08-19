// BoliFlow Email — SMTP Provider
// Used for tenant business emails: invoices, receipts, quotations

import nodemailer from 'nodemailer';
import { EmailProvider, EmailMessage, EmailSendResult, TenantEmailConfig } from '../types.js';

export class SmtpProvider implements EmailProvider {
  name = 'smtp';
  private transporter: nodemailer.Transporter;
  private config: TenantEmailConfig;

  constructor(config: TenantEmailConfig) {
    this.config = config;

    const secure = config.smtpEncryption === 'SSL' || config.smtpPort === 465;

    this.transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort || 587,
      secure,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPassword,
      },
      connectionTimeout: 10000,
      greetingTimeout: 5000,
    });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    try {
      const from = message.from?.email
        ? `"${message.from.name || ''}" <${message.from.email}>`
        : `"${this.config.fromName || ''}" <${this.config.fromEmail || ''}>`;

      const result = await this.transporter.sendMail({
        from,
        to: message.to.map(t => `"${t.name || ''}" <${t.email}>`).join(', '),
        cc: message.cc?.map(c => `"${c.name || ''}" <${c.email}>`).join(', '),
        bcc: message.bcc?.map(b => `"${b.name || ''}" <${b.email}>`).join(', '),
        subject: message.subject,
        html: message.html,
        text: message.text,
        replyTo: message.replyTo?.email,
        attachments: message.attachments?.map(a => ({
          filename: a.filename,
          content: a.content,
          contentType: a.contentType,
        })),
      });

      return {
        success: true,
        messageId: result.messageId,
      };
    } catch (err: any) {
      console.error('[SMTP] Send failed:', err.message);
      return {
        success: false,
        error: err.message || 'SMTP send failed',
      };
    }
  }

  async verify(): Promise<boolean> {
    try {
      await this.transporter.verify();
      return true;
    } catch {
      return false;
    }
  }
}
