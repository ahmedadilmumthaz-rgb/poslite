// BoliFlow API — Tenant Email Settings
// CRUD for per-tenant SMTP configuration

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { emailService } from '../../services/email';

const emailSettingsSchema = z.object({
  provider: z.enum(['MAILGUN', 'SMTP']).default('SMTP'),
  smtpHost: z.string().optional(),
  smtpPort: z.coerce.number().optional(),
  smtpUser: z.string().optional(),
  smtpPassword: z.string().optional(),
  smtpEncryption: z.enum(['TLS', 'SSL', 'NONE']).default('TLS'),
  fromName: z.string().optional(),
  fromEmail: z.string().email().optional(),
  replyTo: z.string().email().optional(),
  enabled: z.boolean().default(false),
});

export async function emailSettingsRoutes(fastify: FastifyInstance) {

  // ── GET /api/email-settings — Get tenant email settings ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const tenantId = (request as any).tenantId || request.user.tenantId;

    const settings = await (fastify as any).prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });

    if (!settings) {
      return { configured: false, enabled: false };
    }

    return {
      configured: true,
      provider: settings.provider,
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpUser: settings.smtpUser,
      smtpEncryption: settings.smtpEncryption,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
      replyTo: settings.replyTo,
      enabled: settings.enabled,
    };
  });

  // ── PUT /api/email-settings — Update tenant email settings ──
  fastify.put('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const tenantId = (request as any).tenantId || request.user.tenantId;
    const body = emailSettingsSchema.parse(request.body);

    const existing = await (fastify as any).prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });

    let settings;
    if (existing) {
      settings = await (fastify as any).prisma.tenantEmailSettings.update({
        where: { tenantId },
        data: body,
      });
    } else {
      settings = await (fastify as any).prisma.tenantEmailSettings.create({
        data: { tenantId, ...body },
      });
    }

    // Invalidate cached provider
    emailService.invalidateTenantProvider(tenantId);

    return {
      message: 'Email settings updated',
      enabled: settings.enabled,
      provider: settings.provider,
    };
  });

  // ── POST /api/email-settings/test — Test SMTP connection ──
  fastify.post('/test', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const tenantId = (request as any).tenantId || request.user.tenantId;
    const { smtpHost, smtpPort, smtpUser, smtpPassword, smtpEncryption } = request.body as any;

    if (!smtpHost || !smtpUser || !smtpPassword) {
      return reply.status(400).send({ error: 'SMTP host, user, and password are required' });
    }

    try {
      const nodemailer = await import('nodemailer');
      const secure = smtpEncryption === 'SSL' || smtpPort === 465;

      const transporter = nodemailer.default.createTransport({
        host: smtpHost,
        port: smtpPort || 587,
        secure,
        auth: { user: smtpUser, pass: smtpPassword },
        connectionTimeout: 10000,
      });

      await transporter.verify();
      return { success: true, message: 'SMTP connection verified successfully' };
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        error: err.message || 'SMTP connection failed',
      });
    }
  });
}
