// BoliFlow Email — Email Service
// Central email service with provider routing and fallback

import { FastifyInstance } from 'fastify';
import {
  EmailProvider, EmailMessage, EmailSendResult,
  TenantEmailConfig, SystemEmailConfig,
} from './types.js';
import { MailgunProvider } from './providers/mailgun.provider.js';
import { SmtpProvider } from './providers/smtp.provider.js';

export class EmailService {
  private systemProvider: MailgunProvider | null = null;
  private tenantProviders = new Map<string, SmtpProvider>();
  private fastify: FastifyInstance | null = null;

  setFastify(fastify: FastifyInstance) {
    this.fastify = fastify;
  }

  // ── System Provider (Mailgun) ──

  initSystemProvider(config: SystemEmailConfig) {
    this.systemProvider = new MailgunProvider(config);
    console.log('[Email] System provider initialized: Mailgun');
  }

  // ── Tenant Provider (SMTP) ──

  private async getTenantProvider(tenantId: string): Promise<SmtpProvider | null> {
    if (this.tenantProviders.has(tenantId)) {
      return this.tenantProviders.get(tenantId)!;
    }

    if (!this.fastify) return null;

    const settings = await (this.fastify as any).prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });

    if (!settings || !settings.enabled || !settings.smtpHost) return null;

    const config: TenantEmailConfig = {
      tenantId: settings.tenantId,
      provider: settings.provider,
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpUser: settings.smtpUser,
      smtpPassword: settings.smtpPassword,
      smtpEncryption: settings.smtpEncryption,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
      enabled: settings.enabled,
    };

    const provider = new SmtpProvider(config);
    this.tenantProviders.set(tenantId, provider);
    return provider;
  }

  invalidateTenantProvider(tenantId: string) {
    this.tenantProviders.delete(tenantId);
  }

  // ── Send: System Email (Mailgun) ──

  async sendSystemEmail(message: EmailMessage): Promise<EmailSendResult> {
    if (!this.systemProvider) {
      console.warn('[Email] System provider not initialized, logging only');
      console.log(`[Email→Console] To: ${message.to.map(t => t.email).join(', ')} | Subject: ${message.subject}`);
      return { success: true, messageId: 'console-only' };
    }

    return this.systemProvider.send(message);
  }

  // ── Send: Tenant Email (SMTP with Mailgun fallback) ──

  async sendTenantEmail(tenantId: string, message: EmailMessage): Promise<EmailSendResult> {
    const provider = await this.getTenantProvider(tenantId);

    if (provider) {
      const result = await provider.send(message);
      if (result.success) return result;

      // Fallback to Mailgun
      console.warn(`[Email] Tenant SMTP failed, falling back to Mailgun: ${result.error}`);
    }

    // Mailgun fallback for business emails
    if (this.systemProvider) {
      const fallbackResult = await this.systemProvider.send(message);
      if (fallbackResult.success) {
        console.log(`[Email] Mailgun fallback successful for tenant ${tenantId}`);
      }
      return fallbackResult;
    }

    console.warn(`[Email] No provider available for tenant ${tenantId}, logging only`);
    console.log(`[Email→Console] Tenant: ${tenantId} | To: ${message.to.map(t => t.email).join(', ')} | Subject: ${message.subject}`);
    return { success: true, messageId: 'console-only' };
  }

  // ── Convenience Methods ──

  async sendPasswordReset(to: string, resetToken: string, userName: string) {
    const resetUrl = `${process.env.FRONTEND_URL || 'https://app.l.boliflow.com'}/reset-password?token=${resetToken}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f97316,#f59e0b);padding:32px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;">B</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:12px 0 0;">BoliFlow POS</h1>
          </div>
          <div style="padding:32px;">
            <h2 style="color:#0f172a;font-size:18px;font-weight:700;margin:0 0 8px;">Password Reset Request</h2>
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${userName},<br><br>
              We received a request to reset your password. Click the button below to set a new password. This link expires in 1 hour.
            </p>
            <a href="${resetUrl}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;margin:0 0 24px;">
              Reset Password
            </a>
            <p style="color:#94a3b8;font-size:12px;line-height:1.5;margin:0;">
              If you didn't request this, you can safely ignore this email. Your password will remain unchanged.
            </p>
          </div>
          <div style="padding:16px 32px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">Powered by BoliFlow SaaS POS</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@l.boliflow.com' },
      to: [{ email: to }],
      subject: 'Reset Your BoliFlow Password',
      html,
      text: `Hi ${userName}, reset your password here: ${resetUrl} (expires in 1 hour)`,
    });
  }

  async sendWelcomeEmail(to: string, userName: string, tenantName: string) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f97316,#f59e0b);padding:32px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;">B</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:12px 0 0;">Welcome to BoliFlow!</h1>
          </div>
          <div style="padding:32px;">
            <h2 style="color:#0f172a;font-size:18px;font-weight:700;margin:0 0 8px;">Your store is ready 🎉</h2>
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 16px;">
              Hi ${userName},<br><br>
              <strong>${tenantName}</strong> has been created on BoliFlow POS. You're on a <strong>14-day free trial</strong> with full access to all features.
            </p>
            <div style="background:#f8fafc;border-radius:12px;padding:20px;margin:0 0 24px;">
              <p style="color:#334155;font-size:13px;font-weight:600;margin:0 0 8px;">Quick Start:</p>
              <ul style="color:#64748b;font-size:13px;line-height:1.8;margin:0;padding-left:20px;">
                <li>Add your products and categories</li>
                <li>Set up your first shift</li>
                <li>Start taking orders</li>
                <li>Check reports daily</li>
              </ul>
            </div>
            <a href="${process.env.FRONTEND_URL || 'https://app.l.boliflow.com'}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
              Open Your POS →
            </a>
          </div>
          <div style="padding:16px 32px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">Powered by BoliFlow SaaS POS</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@l.boliflow.com' },
      to: [{ email: to }],
      subject: `Welcome to BoliFlow — ${tenantName} is Live!`,
      html,
    });
  }

  async sendTrialWarning(to: string, userName: string, daysLeft: number) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f59e0b,#ef4444);padding:32px;text-align:center;">
            <div style="font-size:36px;margin:0 0 8px;">⏰</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:0;">Trial Expiring Soon</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 16px;">
              Hi ${userName},<br><br>
              Your BoliFlow trial expires in <strong style="color:#ef4444;">${daysLeft} day${daysLeft === 1 ? '' : 's'}</strong>. After expiry, your POS will be locked.
            </p>
            <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:12px;padding:16px;margin:0 0 24px;">
              <p style="color:#92400e;font-size:13px;font-weight:600;margin:0;">
                Upgrade now to keep your data, products, and settings safe.
              </p>
            </div>
            <a href="${process.env.FRONTEND_URL || 'https://app.l.boliflow.com'}/settings" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
              Upgrade to Pro →
            </a>
          </div>
          <div style="padding:16px 32px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">Powered by BoliFlow SaaS POS</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@l.boliflow.com' },
      to: [{ email: to }],
      subject: `Your BoliFlow Trial Expires in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`,
      html,
    });
  }

  async sendInvoice(to: string, invoiceData: {
    tenantName: string;
    fromName: string;
    fromEmail: string;
    invoiceNo: string;
    items: Array<{ name: string; qty: number; price: number; total: number }>;
    subtotal: number;
    tax: number;
    total: number;
    currency?: string;
  }) {
    const currency = invoiceData.currency || 'MVR';
    const itemRows = invoiceData.items.map(i => `
      <tr>
        <td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:13px;">${i.name}</td>
        <td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;text-align:center;">${i.qty}</td>
        <td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;text-align:right;">${currency} ${i.price.toFixed(2)}</td>
        <td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">${currency} ${i.total.toFixed(2)}</td>
      </tr>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:540px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="padding:32px;border-bottom:1px solid #e2e8f0;">
            <h2 style="color:#0f172a;font-size:22px;font-weight:800;margin:0;">Invoice</h2>
            <p style="color:#64748b;font-size:13px;margin:4px 0 0;">${invoiceData.invoiceNo} • ${new Date().toLocaleDateString()}</p>
          </div>
          <div style="padding:24px 32px;">
            <table style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="background:#f8fafc;">
                  <th style="padding:10px 16px;text-align:left;color:#64748b;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Item</th>
                  <th style="padding:10px 16px;text-align:center;color:#64748b;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Qty</th>
                  <th style="padding:10px 16px;text-align:right;color:#64748b;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Price</th>
                  <th style="padding:10px 16px;text-align:right;color:#64748b;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Total</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>
            <div style="margin-top:16px;border-top:2px solid #e2e8f0;padding-top:16px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                <span style="color:#64748b;font-size:13px;">Subtotal</span>
                <span style="color:#334155;font-size:13px;font-weight:600;">${currency} ${invoiceData.subtotal.toFixed(2)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                <span style="color:#64748b;font-size:13px;">Tax</span>
                <span style="color:#334155;font-size:13px;font-weight:600;">${currency} ${invoiceData.tax.toFixed(2)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;padding-top:12px;border-top:2px solid #0f172a;">
                <span style="color:#0f172a;font-size:15px;font-weight:800;">Total</span>
                <span style="color:#f97316;font-size:15px;font-weight:800;">${currency} ${invoiceData.total.toFixed(2)}</span>
              </div>
            </div>
          </div>
          <div style="padding:16px 32px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">Thank you for your business • ${invoiceData.tenantName}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendTenantEmail(invoiceData.fromEmail ? '' : '', {
      from: { name: invoiceData.fromName, email: invoiceData.fromEmail },
      to: [{ email: to }],
      subject: `Invoice ${invoiceData.invoiceNo} from ${invoiceData.tenantName}`,
      html,
    });
  }

  async sendReceipt(to: string, receiptData: {
    tenantName: string;
    fromName: string;
    fromEmail: string;
    orderNo: string;
    items: Array<{ name: string; qty: number; total: number }>;
    total: number;
    paymentMethod: string;
    currency?: string;
  }) {
    const currency = receiptData.currency || 'MVR';
    const itemRows = receiptData.items.map(i => `
      <tr>
        <td style="padding:8px 0;color:#334155;font-size:13px;">${i.name} × ${i.qty}</td>
        <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">${currency} ${i.total.toFixed(2)}</td>
      </tr>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:400px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#10b981,#059669);padding:24px;text-align:center;">
            <div style="font-size:32px;margin:0 0 4px;">✓</div>
            <h1 style="color:#fff;font-size:18px;font-weight:800;margin:0;">Payment Received</h1>
            <p style="color:rgba(255,255,255,0.8);font-size:12px;margin:4px 0 0;">${receiptData.orderNo}</p>
          </div>
          <div style="padding:24px;">
            <table style="width:100%;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:12px;">
              ${itemRows}
            </table>
            <div style="display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #e2e8f0;margin-bottom:12px;">
              <span style="color:#0f172a;font-size:16px;font-weight:800;">Total</span>
              <span style="color:#10b981;font-size:16px;font-weight:800;">${currency} ${receiptData.total.toFixed(2)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;">
              <span style="color:#64748b;font-size:13px;">Payment</span>
              <span style="color:#334155;font-size:13px;font-weight:600;">${receiptData.paymentMethod}</span>
            </div>
          </div>
          <div style="padding:16px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">${receiptData.tenantName} • Powered by BoliFlow</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendTenantEmail('', {
      from: { name: receiptData.fromName, email: receiptData.fromEmail },
      to: [{ email: to }],
      subject: `Receipt ${receiptData.orderNo} — ${receiptData.tenantName}`,
      html,
    });
  }

  async sendSecurityAlert(to: string, userName: string, action: string, details: string) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#ef4444,#dc2626);padding:24px;text-align:center;">
            <div style="font-size:32px;margin:0 0 4px;">🔒</div>
            <h1 style="color:#fff;font-size:18px;font-weight:800;margin:0;">Security Alert</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0;">
              Hi ${userName},<br><br>
              <strong>${action}</strong> was performed on your account.
            </p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px;margin:16px 0;">
              <p style="color:#991b1b;font-size:13px;margin:0;">${details}</p>
            </div>
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              If this wasn't you, reset your password immediately and contact support.
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: { name: 'BoliFlow Security', email: process.env.MAILGUN_FROM_EMAIL || 'security@l.boliflow.com' },
      to: [{ email: to }],
      subject: `Security Alert: ${action}`,
      html,
    });
  }
}

export const emailService = new EmailService();
