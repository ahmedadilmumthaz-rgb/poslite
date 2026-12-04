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

  // ── Send: Tenant Email (delivered via Mailgun) ──

  async sendTenantEmail(tenantId: string, message: EmailMessage): Promise<EmailSendResult> {
    // All email (system + tenant business) is delivered via Mailgun using the .env
    // credentials. Force the system "from" (verified Mailgun domain) to guarantee
    // deliverability, regardless of tenant SMTP configuration.
    return this.sendSystemEmail({
      ...message,
      from: {
        name: process.env.MAILGUN_FROM_NAME || 'BoliFlow',
        email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com',
      },
    });
  }

  // ── Convenience Methods ──

  async sendPasswordReset(to: string, resetToken: string, userName: string) {
    const resetUrl = `${process.env.FRONTEND_URL || 'https://app.boliflow.com'}/reset-password?token=${resetToken}`;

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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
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
              <strong>${tenantName}</strong> has been created on BoliFlow POS. You're on a <strong>30-day free trial</strong> with full access to all features.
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
            <a href="${process.env.FRONTEND_URL || 'https://app.boliflow.com'}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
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
            <a href="${process.env.FRONTEND_URL || 'https://app.boliflow.com'}/settings" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `Your BoliFlow Trial Expires in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`,
      html,
    });
  }

  async sendInvoice(to: string, invoiceData: {
    tenantId?: string;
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

    return this.sendTenantEmail(invoiceData.tenantId || '', {
      from: { name: invoiceData.fromName, email: invoiceData.fromEmail },
      to: [{ email: to }],
      subject: `Invoice ${invoiceData.invoiceNo} from ${invoiceData.tenantName}`,
      html,
    });
  }

  async sendReceipt(to: string, receiptData: {
    tenantId?: string;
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

    return this.sendTenantEmail(receiptData.tenantId || '', {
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
      from: { name: 'BoliFlow Security', email: process.env.MAILGUN_FROM_EMAIL || 'security@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `Security Alert: ${action}`,
      html,
    });
  }

  async sendTeamInvite(to: string, inviteeName: string, tenantName: string, inviteToken: string, role: string) {
    const inviteUrl = `${process.env.FRONTEND_URL || 'https://app.boliflow.com'}/accept-invite?token=${inviteToken}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f97316,#f59e0b);padding:32px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;">B</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:12px 0 0;">You're Invited!</h1>
          </div>
          <div style="padding:32px;">
            <h2 style="color:#0f172a;font-size:18px;font-weight:700;margin:0 0 8px;">Join ${tenantName}</h2>
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${inviteeName},<br><br>
              You've been invited to join <strong>${tenantName}</strong> on BoliFlow POS as a <strong>${role}</strong>. Click the button below to create your account and get started. This invite expires in 7 days.
            </p>
            <a href="${inviteUrl}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;margin:0 0 24px;">
              Accept Invite & Create Account
            </a>
            <p style="color:#94a3b8;font-size:12px;line-height:1.5;margin:0;">
              If you weren't expecting this invite, you can safely ignore this email.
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `You're invited to join ${tenantName} on BoliFlow`,
      html,
      text: `Hi ${inviteeName}, you've been invited to join ${tenantName} on BoliFlow as a ${role}. Accept here: ${inviteUrl} (expires in 7 days)`,
    });
  }

  async sendAccessRequestReceived(to: string, name: string, businessName: string) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f97316,#f59e0b);padding:32px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;">B</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:12px 0 0;">Request Received</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${name},<br><br>
              We've received your request to access BoliFlow for <strong>${businessName}</strong>. Our team will review it shortly and send you a sign-up link once approved.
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: 'Your BoliFlow access request has been received',
      html,
    });
  }

  async sendAccessApproved(to: string, name: string, businessName: string, inviteToken: string) {
    const inviteUrl = `${process.env.FRONTEND_URL || 'https://app.boliflow.com'}/accept-invite?token=${inviteToken}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f97316,#f59e0b);padding:32px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;">B</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:12px 0 0;">Access Approved!</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${name},<br><br>
              Your request for <strong>${businessName}</strong> has been approved. Click the button below to create your account as the store manager. This link expires in 7 days.
            </p>
            <a href="${inviteUrl}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;margin:0 0 24px;">
              Create Your Account →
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `${businessName} is ready — create your BoliFlow account`,
      html,
      text: `Hi ${name}, your access request for ${businessName} was approved. Create your account here: ${inviteUrl} (expires in 7 days)`,
    });
  }

  async sendUpgradeActivated(to: string, name: string, businessName: string) {
    const price = (process.env.UPGRADE_PRO_PRICE_MONTHLY ? Number(process.env.UPGRADE_PRO_PRICE_MONTHLY) : 99).toFixed(2);
    const currency = process.env.UPGRADE_CURRENCY || 'USD';
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#10b981,#059669);padding:32px;text-align:center;">
            <div style="font-size:36px;margin:0 0 8px;">🎉</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:0;">Welcome to BoliFlow PRO</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 16px;">
              Hi ${name},<br><br>
              Your upgrade for <strong>${businessName}</strong> has been approved and <strong>PRO is now active</strong> (${currency} ${price}/month).
            </p>
            <div style="background:#f8fafc;border-radius:12px;padding:20px;margin:0 0 24px;">
              <p style="color:#334155;font-size:13px;font-weight:600;margin:0 0 8px;">Now included on every outlet:</p>
              <ul style="color:#64748b;font-size:13px;line-height:1.8;margin:0;padding-left:20px;">
                <li>Unlimited outlets with per-outlet branding</li>
                <li>Loyalty &amp; reviews</li>
                <li>Priority support</li>
              </ul>
            </div>
            <a href="${process.env.FRONTEND_URL || 'https://app.boliflow.com'}/settings" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
              Add More Outlets →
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `${businessName} is now on BoliFlow PRO 🎉`,
      html,
      text: `Hi ${name}, your upgrade for ${businessName} has been approved. PRO is now active at ${currency} ${price}/month.`,
    });
  }

  async sendInactivityWarning(to: string, name: string, businessName: string, days: number) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#f59e0b,#ef4444);padding:32px;text-align:center;">
            <div style="font-size:36px;margin:0 0 8px;">⏰</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:0;">Account Inactive</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${name},<br><br>
              <strong>${businessName}</strong> has been inactive for ${days} days. If there is no activity within the next ${days === 15 ? 5 : 5} days, your account will be automatically suspended.
            </p>
            <a href="${process.env.FRONTEND_URL || 'https://app.boliflow.com'}" style="display:block;text-align:center;background:#f97316;color:#fff;font-size:14px;font-weight:700;padding:14px 24px;border-radius:12px;text-decoration:none;">
              Sign In to Keep Your Account Active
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `${businessName} will be suspended soon`,
      html,
    });
  }

  async sendAccountSuspended(to: string, name: string, businessName: string) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:'Inter',Arial,sans-serif;">
        <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <div style="background:linear-gradient(135deg,#ef4444,#b91c1c);padding:32px;text-align:center;">
            <div style="font-size:36px;margin:0 0 8px;">⚠️</div>
            <h1 style="color:#fff;font-size:20px;font-weight:800;margin:0;">Account Suspended</h1>
          </div>
          <div style="padding:32px;">
            <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
              Hi ${name},<br><br>
              <strong>${businessName}</strong> has been suspended due to inactivity. Contact support to reactivate your account.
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
      from: { name: process.env.MAILGUN_FROM_NAME || 'BoliFlow', email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com' },
      to: [{ email: to }],
      subject: `${businessName} has been suspended`,
      html,
    });
  }

  async sendDailyZReport(
    to: string,
    ownerName: string,
    report: {
      reportId: string;
      timestamp: string;
      shopName: string;
      counterName?: string;
      cashierName?: string;
      currencySymbol?: string;
      totalRevenue: number;
      totalGross?: number;
      totalDiscount?: number;
      totalTax?: number;
      netSales?: number;
      orderCount: number;
      cashExpected: number;
      cashCounted: number;
      variance: number;
      paymentBreakdown?: { method: string; total: number; count?: number }[];
      productsSold?: { name: string; qty: number; revenue: number }[];
      revenueByType?: { orderType: string; revenue: number }[];
      notes?: string;
    }
  ) {
    const symbol = report.currencySymbol || '$';
    const reportDate = new Date(report.timestamp || Date.now()).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const reportTime = new Date(report.timestamp || Date.now()).toLocaleTimeString();
    const isMatched = Math.abs(report.variance) < 0.01;
    const varianceColor = isMatched ? '#059669' : report.variance > 0 ? '#2563eb' : '#dc2626';
    const varianceText = isMatched
      ? '✓ Exact Match'
      : `${report.variance > 0 ? '+' : ''}${symbol}${report.variance.toFixed(2)}`;

    // Format products sold table rows
    const productsHtml = (report.productsSold && report.productsSold.length > 0)
      ? report.productsSold.map((p, idx) => `
        <tr style="border-bottom:1px solid #f1f5f9;font-size:13px;">
          <td style="padding:10px 8px;font-weight:700;color:#1e293b;">#${idx + 1} ${p.name}</td>
          <td style="padding:10px 8px;text-align:center;font-weight:700;color:#0f172a;">${p.qty} pcs</td>
          <td style="padding:10px 8px;text-align:right;font-weight:800;color:#ea580c;">${symbol}${Number(p.revenue).toFixed(2)}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="3" style="padding:16px;text-align:center;color:#94a3b8;font-size:12px;">No individual item breakdown available</td></tr>';

    // Format payment breakdown rows
    const paymentsHtml = (report.paymentBreakdown && report.paymentBreakdown.length > 0)
      ? report.paymentBreakdown.map((pm) => `
        <tr style="border-bottom:1px solid #f1f5f9;font-size:13px;">
          <td style="padding:8px;font-weight:600;color:#334155;">${pm.method}</td>
          <td style="padding:8px;text-align:right;font-weight:700;color:#0f172a;">${symbol}${Number(pm.total).toFixed(2)}</td>
        </tr>
      `).join('')
      : `
        <tr style="border-bottom:1px solid #f1f5f9;font-size:13px;"><td style="padding:8px;color:#64748b;">Cash</td><td style="padding:8px;text-align:right;font-weight:700;">${symbol}${Number(report.cashExpected || 0).toFixed(2)}</td></tr>
        <tr style="border-bottom:1px solid #f1f5f9;font-size:13px;"><td style="padding:8px;color:#64748b;">Card & QR Pay</td><td style="padding:8px;text-align:right;font-weight:700;">${symbol}${Number((report.totalRevenue || 0) - (report.cashExpected || 0)).toFixed(2)}</td></tr>
      `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Daily Z-Report - ${report.shopName}</title>
      </head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
        <div style="max-width:600px;margin:32px auto;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);border:1px solid #e2e8f0;">
          
          <!-- BRAND HEADER -->
          <div style="background:linear-gradient(135deg,#f97316,#ea580c);padding:28px;text-align:center;color:#ffffff;">
            <div style="font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;opacity:0.9;">DAILY REGISTER CLOSING</div>
            <h1 style="margin:6px 0 2px;font-size:24px;font-weight:900;color:#ffffff;">${report.shopName}</h1>
            <div style="font-size:13px;opacity:0.9;">Report ID: <strong>${report.reportId}</strong> • ${reportDate}</div>
          </div>

          <!-- EXECUTIVE SUMMARY CARDS -->
          <div style="padding:24px;">
            <p style="margin:0 0 16px;font-size:14px;color:#64748b;">
              Hi <strong>${ownerName}</strong>,<br>
              The register has been closed at <strong>${reportTime}</strong>. Here is your official daily business performance summary:
            </p>

            <table style="width:100%;border-collapse:separate;border-spacing:8px;margin-bottom:20px;">
              <tr>
                <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;text-align:center;width:50%;">
                  <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;">Total Revenue</div>
                  <div style="font-size:22px;font-weight:900;color:#059669;margin-top:4px;">${symbol}${Number(report.totalRevenue).toFixed(2)}</div>
                  <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Gross: ${symbol}${Number(report.totalGross || report.totalRevenue).toFixed(2)}</div>
                </td>
                <td style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;text-align:center;width:50%;">
                  <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;">Completed Orders</div>
                  <div style="font-size:22px;font-weight:900;color:#0f172a;margin-top:4px;">${report.orderCount}</div>
                  <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Avg: ${symbol}${(report.orderCount > 0 ? report.totalRevenue / report.orderCount : 0).toFixed(2)} / order</div>
                </td>
              </tr>
            </table>

            <!-- CASH DRAWER RECONCILIATION -->
            <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:16px;padding:18px;margin-bottom:24px;">
              <div style="font-size:12px;font-weight:800;color:#9a3412;text-transform:uppercase;margin-bottom:10px;">
                💵 Physical Cash Drawer Reconciliation
              </div>
              <table style="width:100%;font-size:13px;border-collapse:collapse;">
                <tr>
                  <td style="padding:4px 0;color:#431407;">Expected Cash:</td>
                  <td style="padding:4px 0;text-align:right;font-weight:700;color:#0f172a;">${symbol}${Number(report.cashExpected).toFixed(2)}</td>
                </tr>
                <tr>
                  <td style="padding:4px 0;color:#431407;">Counted Cash in Drawer:</td>
                  <td style="padding:4px 0;text-align:right;font-weight:700;color:#0f172a;">${symbol}${Number(report.cashCounted).toFixed(2)}</td>
                </tr>
                <tr style="border-top:1px solid #fdba74;">
                  <td style="padding:8px 0 0;font-weight:800;color:#431407;">Cash Variance (Over/Short):</td>
                  <td style="padding:8px 0 0;text-align:right;font-weight:900;color:${varianceColor};font-size:14px;">
                    ${varianceText}
                  </td>
                </tr>
              </table>
            </div>

            <!-- PRODUCTS SOLD BREAKDOWN -->
            <div style="margin-bottom:24px;">
              <div style="font-size:14px;font-weight:800;color:#0f172a;margin-bottom:10px;display:flex;align-items:center;gap:6px;">
                🏆 Products Sold Breakdown
              </div>
              <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
                <thead>
                  <tr style="background:#f1f5f9;text-align:left;font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;">
                    <th style="padding:10px 8px;">Product Name</th>
                    <th style="padding:10px 8px;text-align:center;">Qty Sold</th>
                    <th style="padding:10px 8px;text-align:right;">Total Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  ${productsHtml}
                </tbody>
              </table>
            </div>

            <!-- PAYMENT BREAKDOWN & REGISTER DETAILS -->
            <div style="margin-bottom:24px;">
              <div style="font-size:14px;font-weight:800;color:#0f172a;margin-bottom:10px;">
                💳 Payment Method Breakdown
              </div>
              <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
                <thead>
                  <tr style="background:#f1f5f9;text-align:left;font-size:11px;font-weight:800;color:#475569;text-transform:uppercase;">
                    <th style="padding:8px;">Payment Method</th>
                    <th style="padding:8px;text-align:right;">Total Amount</th>
                  </tr>
                </thead>
                <tbody>
                  ${paymentsHtml}
                </tbody>
              </table>
            </div>

            <!-- REGISTER INFO & NOTES -->
            <div style="background:#f8fafc;border-radius:12px;padding:14px;font-size:12px;color:#64748b;line-height:1.5;">
              <div><strong>Counter:</strong> ${report.counterName || 'Express Register 01'}</div>
              ${report.cashierName ? `<div><strong>Cashier:</strong> ${report.cashierName}</div>` : ''}
              ${report.notes ? `<div><strong>Closing Notes:</strong> ${report.notes}</div>` : ''}
            </div>

          </div>

          <!-- FOOTER -->
          <div style="padding:16px 24px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;">
            Powered by <strong>BoliFlow SaaS POS</strong> • 100% Free POS for Cafes & Takeouts
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: {
        name: process.env.MAILGUN_FROM_NAME || 'BoliFlow POS',
        email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com',
      },
      to: [{ email: to }],
      subject: `📊 Daily Z-Report: ${report.shopName} — ${symbol}${Number(report.totalRevenue).toFixed(2)} (${reportDate})`,
      html,
      text: `Daily Z-Report for ${report.shopName}\nDate: ${reportDate}\nTotal Revenue: ${symbol}${Number(report.totalRevenue).toFixed(2)}\nTotal Orders: ${report.orderCount}\nVariance: ${varianceText}\nReport ID: ${report.reportId}`,
    });
  }

  async sendDigitalReceipt(to: string, customerName: string, orderData: any) {
    const symbol = orderData.currencySymbol || '$';
    const shopName = orderData.shopName || 'BoliFlow Cafe';
    const orderNo = orderData.orderNo || orderData.id || 'N/A';
    const orderDate = new Date(orderData.timestamp || Date.now()).toLocaleDateString('en-US', {
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const itemsHtml = (orderData.items || []).map((it: any) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#1e293b;">
          <strong>${it.quantity || it.qty || 1}x</strong> ${it.name || it.product?.name || 'Item'}
          ${it.variantName ? `<span style="display:inline-block;margin-left:4px;padding:2px 6px;border-radius:6px;background:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:700;">${it.variantName}</span>` : ''}
          ${Array.isArray(it.modifiers) && it.modifiers.length > 0 ? `<div style="font-size:11px;color:#d97706;margin-top:2px;">${it.modifiers.map((m: any) => `+ ${m.name}`).join(', ')}</div>` : ''}
          ${it.notes ? `<div style="font-size:11px;color:#ea580c;font-style:italic;">"${it.notes}"</div>` : ''}
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#1e293b;text-align:right;font-weight:700;">
          ${symbol}${Number(it.total || (it.price * (it.quantity || it.qty || 1))).toFixed(2)}
        </td>
      </tr>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Receipt for Order #${orderNo}</title>
      </head>
      <body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <div style="max-width:480px;margin:30px auto;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 10px 25px rgba(0,0,0,0.05);border:1px solid #e2e8f0;">
          <!-- HEADER -->
          <div style="background:linear-gradient(135deg,#f97316,#ea580c);padding:28px 24px;text-align:center;color:#ffffff;">
            <div style="font-size:28px;margin-bottom:6px;">🧾</div>
            <h1 style="margin:0;font-size:22px;font-weight:900;letter-spacing:-0.5px;">${shopName}</h1>
            <p style="margin:4px 0 0 0;font-size:13px;color:rgba(255,255,255,0.85);">Order #${orderNo} • ${orderData.orderType || 'TAKEOUT'}${orderData.tableName ? ` (${orderData.tableName})` : ''}</p>
          </div>

          <!-- BODY -->
          <div style="padding:24px;">
            <div style="margin-bottom:18px;font-size:12px;color:#64748b;display:flex;justify-content:space-between;">
              <span><strong>Date:</strong> ${orderDate}</span>
              <span><strong>Customer:</strong> ${customerName || 'Valued Customer'}</span>
            </div>

            <!-- ITEMS TABLE -->
            <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
              <thead>
                <tr>
                  <th style="padding:8px 0;border-bottom:2px solid #e2e8f0;text-align:left;font-size:11px;text-transform:uppercase;color:#94a3b8;font-weight:700;">Item</th>
                  <th style="padding:8px 0;border-bottom:2px solid #e2e8f0;text-align:right;font-size:11px;text-transform:uppercase;color:#94a3b8;font-weight:700;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>

            <!-- TOTALS -->
            <div style="background:#f8fafc;border-radius:16px;padding:16px;margin-bottom:18px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#64748b;">
                <span>Subtotal</span>
                <span>${symbol}${Number(orderData.subtotal || 0).toFixed(2)}</span>
              </div>
              ${Number(orderData.discount || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#ef4444;">
                  <span>Discount</span>
                  <span>-${symbol}${Number(orderData.discount).toFixed(2)}</span>
                </div>
              ` : ''}
              ${Number(orderData.tax || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#64748b;">
                  <span>Tax</span>
                  <span>${symbol}${Number(orderData.tax).toFixed(2)}</span>
                </div>
              ` : ''}
              ${Number(orderData.serviceCharge || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#64748b;">
                  <span>Service Charge</span>
                  <span>${symbol}${Number(orderData.serviceCharge).toFixed(2)}</span>
                </div>
              ` : ''}
              ${Number(orderData.tip || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#059669;font-weight:700;">
                  <span>Tip / Gratuity</span>
                  <span>+${symbol}${Number(orderData.tip).toFixed(2)}</span>
                </div>
              ` : ''}
              <div style="display:flex;justify-content:space-between;padding-top:10px;margin-top:6px;border-top:1px dashed #cbd5e1;font-size:18px;font-weight:900;color:#0f172a;">
                <span>Total Paid</span>
                <span style="color:#ea580c;">${symbol}${Number(orderData.total || 0).toFixed(2)}</span>
              </div>
            </div>

            <!-- PAYMENT & LOYALTY -->
            <div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;font-size:12px;color:#475569;margin-bottom:14px;">
              <div><strong>Payment Method:</strong> ${orderData.paymentMethod || 'CASH'}</div>
              ${orderData.loyaltyPointsEarned ? `<div style="margin-top:4px;color:#d97706;font-weight:700;">⭐ Loyalty Points Earned: +${orderData.loyaltyPointsEarned} pts</div>` : ''}
              ${orderData.loyaltyPointsBalance != null ? `<div style="margin-top:2px;color:#64748b;">Total Loyalty Balance: ${orderData.loyaltyPointsBalance} pts</div>` : ''}
            </div>

            <div style="text-align:center;font-size:12px;color:#94a3b8;font-style:italic;margin-top:20px;">
              Thank you for your patronage! We look forward to serving you again.
            </div>
          </div>

          <!-- FOOTER -->
          <div style="padding:14px 24px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;">
            Powered by <strong>BoliFlow POS</strong> • Digital e-Receipt
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendSystemEmail({
      from: {
        name: process.env.MAILGUN_FROM_NAME || shopName,
        email: process.env.MAILGUN_FROM_EMAIL || 'noreply@opt.boliflow.com',
      },
      to: [{ email: to, name: customerName }],
      subject: `🧾 Your receipt from ${shopName} (Order #${orderNo})`,
      html,
      text: `Receipt from ${shopName}\nOrder #${orderNo}\nDate: ${orderDate}\nTotal: ${symbol}${Number(orderData.total || 0).toFixed(2)}\nThank you!`,
    });
  }
}

export const emailService = new EmailService();
