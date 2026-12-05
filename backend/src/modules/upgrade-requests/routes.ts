// BoliFlow API — Upgrade Requests Module
// Bank-transfer PRO upgrades: tenant submits request + payment proof,
// SUPER_ADMIN reviews receipt and approves (activates PRO) or rejects.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { emailService } from '../../services/email';
import { logger } from '../../utils/logger';
import { changeTenantStatus } from '../../services/tenant-lifecycle';

const submitSchema = z.object({
  requestedPlan: z.enum(['PRO', 'ENTERPRISE']).default('PRO'),
  outletCount: z.number().int().min(1).max(1000).default(1),
  billingPeriod: z.enum(['MONTHLY']).default('MONTHLY'),
  notes: z.string().max(500).optional(),
});

const receiptSchema = z.object({
  // Accept an http(s) URL (S3/R2 upload) or the client-side data:image fallback
  receiptUrl: z.string().refine(
    (v) => /^https?:\/\//.test(v) || /^data:image\//.test(v),
    'Receipt must be an http(s) URL or a data:image URL'
  ),
  receiptKey: z.string().optional(),
});

const listQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});

// ── Authenticated routes (registered at /api/upgrade-requests) ──
export async function upgradeRequestRoutes(fastify: FastifyInstance) {

  // POST / — create an upgrade request
  fastify.post('/', {
    preHandler: [fastify.authenticate],
    config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = submitSchema.parse(request.body);
    const tenantId = request.user.tenantId as string;

    const tenant = await fastify.prisma.tenant.findFirst({ where: { id: tenantId, deletedAt: null } });
    if (!tenant) {
      return reply.status(404).send({ error: 'Tenant not found' });
    }
    if (tenant.plan !== 'STANDARD') {
      return reply.status(400).send({ error: 'Your account is already on a paid plan' });
    }

    const existing = await fastify.prisma.upgradeRequest.findFirst({
      where: { tenantId, status: 'PENDING' },
    });
    if (existing) {
      return reply.status(409).send({ error: 'An upgrade request is already pending for your account', id: existing.id });
    }

    const priceMonthly = Number(process.env.UPGRADE_PRO_PRICE_MONTHLY) || 99;
    const paymentReference = `UPG-${randomBytes(3).toString('hex').toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

    const upgradeRequest = await fastify.prisma.upgradeRequest.create({
      data: {
        tenantId,
        requestedPlan: body.requestedPlan,
        outletCount: body.outletCount,
        billingPeriod: body.billingPeriod,
        priceMonthly,
        paymentReference,
        notes: body.notes || null,
      },
    });

    logger.tenant({ action: 'upgrade_request_submitted', tenantId, userId: request.user.id });
    return reply.status(201).send(upgradeRequest);
  });

  // GET /info — payment instructions for the upgrade modal
  fastify.get('/info', {
    preHandler: [fastify.authenticate],
  }, async (_request: FastifyRequest) => {
    return {
      bankAccountName: process.env.UPGRADE_BANK_NAME || 'BoliFlow Ltd',
      bankAccountNumber: process.env.UPGRADE_BANK_NUMBER || '1234 5678 9012',
      priceMonthly: Number(process.env.UPGRADE_PRO_PRICE_MONTHLY) || 99,
      currency: process.env.UPGRADE_CURRENCY || 'USD',
      billingPeriod: 'MONTHLY',
    };
  });

  // POST /:id/receipt — attach bank-transfer payment proof
  fastify.post('/:id/receipt', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = receiptSchema.parse(request.body);

    const upgradeRequest = await fastify.prisma.upgradeRequest.findUnique({ where: { id } });
    if (!upgradeRequest) {
      return reply.status(404).send({ error: 'Upgrade request not found' });
    }
    if (upgradeRequest.tenantId !== request.user.tenantId) {
      return reply.status(403).send({ error: 'You can only update your own upgrade request' });
    }
    if (upgradeRequest.status !== 'PENDING') {
      return reply.status(409).send({ error: `Request already ${upgradeRequest.status.toLowerCase()}` });
    }

    const updated = await fastify.prisma.upgradeRequest.update({
      where: { id },
      data: { receiptUrl: body.receiptUrl, receiptKey: body.receiptKey || null },
    });

    return updated;
  });
}

// ── Admin routes (registered at /api/admin/upgrade-requests) ──
export async function upgradeRequestAdminRoutes(fastify: FastifyInstance) {

  async function assertSuperAdmin(request: FastifyRequest, reply: FastifyReply): Promise<boolean> {
    if (request.user.role !== 'SUPER_ADMIN') {
      reply.status(403).send({ error: 'Super admin access required' });
      return false;
    }
    return true;
  }

  // GET /?status=PENDING|APPROVED|REJECTED — list requests
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!await assertSuperAdmin(request, reply)) return;
    const query = listQuerySchema.parse(request.query || {});
    const requests = await fastify.prisma.upgradeRequest.findMany({
      where: query.status ? { status: query.status } : {},
      orderBy: { createdAt: 'desc' },
      include: { tenant: { select: { id: true, name: true, slug: true, plan: true, status: true } } },
    });
    return requests;
  });

  // POST /:id/approve — activate PRO + mark request approved
  fastify.post('/:id/approve', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!await assertSuperAdmin(request, reply)) return;
    const { id } = request.params as { id: string };

    const upgradeRequest = await fastify.prisma.upgradeRequest.findUnique({
      where: { id },
      include: { tenant: { include: { users: { select: { email: true, name: true } } } } },
    });
    if (!upgradeRequest) {
      return reply.status(404).send({ error: 'Upgrade request not found' });
    }
    if (upgradeRequest.status !== 'PENDING') {
      return reply.status(409).send({ error: `Request already ${upgradeRequest.status.toLowerCase()}` });
    }
    if (upgradeRequest.tenant?.deletedAt || upgradeRequest.tenant?.status === 'ARCHIVED') {
      return reply.status(409).send({ error: 'Tenant is archived' });
    }

    const tenantId = upgradeRequest.tenantId;
    const requestedPlan = upgradeRequest.requestedPlan as 'PRO' | 'ENTERPRISE';

    await fastify.prisma.$transaction(async (tx) => {
      await tx.subscription.upsert({
        where: { tenantId },
        create: { tenantId, plan: requestedPlan, status: 'ACTIVE' },
        update: { plan: requestedPlan, status: 'ACTIVE', trialEndsAt: null },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { plan: requestedPlan } });
      await changeTenantStatus(tx, {
        tenantId,
        status: 'ACTIVE',
        reason: 'upgrade approved',
        actorId: request.user.id,
      });
    });

    const approved = await fastify.prisma.upgradeRequest.update({
      where: { id },
      data: { status: 'APPROVED', resolvedBy: request.user.id, resolvedAt: new Date() },
    });

    const recipient = upgradeRequest.tenant?.users?.[0];
    if (recipient) {
      emailService.sendUpgradeActivated(recipient.email, recipient.name || 'there', upgradeRequest.tenant.name).catch((err) => {
        logger.warn('upgrade_request:approve_email_failed', { error: err.message });
      });
    }

    logger.tenant({ action: 'upgrade_request_approved', tenantId, userId: request.user.id });
    return { success: true, ...approved };
  });

  // POST /:id/reject — reject the request (optional reason)
  fastify.post('/:id/reject', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!await assertSuperAdmin(request, reply)) return;
    const { id } = request.params as { id: string };
    const { reason } = (request.body || {}) as { reason?: string };

    const upgradeRequest = await fastify.prisma.upgradeRequest.findUnique({ where: { id } });
    if (!upgradeRequest) {
      return reply.status(404).send({ error: 'Upgrade request not found' });
    }
    if (upgradeRequest.status !== 'PENDING') {
      return reply.status(409).send({ error: `Request already ${upgradeRequest.status.toLowerCase()}` });
    }

    const rejected = await fastify.prisma.upgradeRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        resolutionNote: (reason || '').trim().slice(0, 500) || null,
        resolvedBy: request.user.id,
        resolvedAt: new Date(),
      },
    });

    logger.tenant({ action: 'upgrade_request_rejected', tenantId: upgradeRequest.tenantId, userId: request.user.id });
    return { success: true, ...rejected };
  });
}