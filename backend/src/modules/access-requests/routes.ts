// BoliFlow API — Access Requests Module
// Public access requests + SUPER_ADMIN approval/rejection.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomBytes } from 'crypto';
import { emailService } from '../../services/email';
import { logger } from '../../utils/logger';
import { accessRequestSchema, createAccessRequest } from '../../services/access-requests';
import { trialEndsAt as computeTrialEndsAt } from '../../config/plans';

async function generateUniqueSlug(prisma: any, name: string): Promise<string> {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'store';
  let slug = base;
  let i = 1;
  // Reserved slugs (including archived tenants) still count: slug is globally
  // unique, so reusing one would violate the constraint.
  while (await prisma.tenant.findUnique({ where: { slug } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

// ── Public routes (registered at /api/access-requests) ──
export async function accessRequestRoutes(fastify: FastifyInstance) {
  fastify.post('/', {
    config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = accessRequestSchema.parse(request.body);
    const result = await createAccessRequest(fastify.prisma, body, request.ip);

    if (!result.ok) {
      return reply.status(result.status).send({ error: result.error });
    }

    return reply.status(201).send({ id: result.id, message: 'Request received' });
  });
}

// ── Admin routes (registered at /api/admin/access-requests) ──
export async function accessRequestAdminRoutes(fastify: FastifyInstance) {
  // GET — list all requests
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'SUPER_ADMIN') {
      return reply.status(403).send({ error: 'Super admin access required' });
    }

    const requests = await fastify.prisma.accessRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: { tenant: { select: { id: true, name: true, status: true } } },
    });

    return requests;
  });

  // POST /:id/approve — create tenant + invite + send signup link
  fastify.post('/:id/approve', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'SUPER_ADMIN') {
      return reply.status(403).send({ error: 'Super admin access required' });
    }

    const { id } = request.params as { id: string };
    const accessRequest = await fastify.prisma.accessRequest.findUnique({ where: { id } });

    if (!accessRequest) {
      return reply.status(404).send({ error: 'Request not found' });
    }
    if (accessRequest.status !== 'PENDING') {
      return reply.status(409).send({ error: `Request already ${accessRequest.status.toLowerCase()}` });
    }

    // Create tenant + default outlet + 30-day trial subscription
    const slug = await generateUniqueSlug(fastify.prisma, accessRequest.businessName);
    const trialEnd = computeTrialEndsAt();
    const tenant = await fastify.prisma.tenant.create({
      data: {
        name: accessRequest.businessName,
        slug,
        plan: 'STANDARD',
        status: 'TRIALING',
        outlets: {
          create: { name: `${accessRequest.businessName} - Main`, code: `${slug}-01` },
        },
        subscription: {
          create: { plan: 'STANDARD', status: 'TRIAL', trialEndsAt: trialEnd },
        },
      },
    });

    // Create MANAGER invite (7-day expiry)
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await fastify.prisma.invite.create({
      data: {
        tenantId: tenant.id,
        email: accessRequest.email,
        name: accessRequest.name,
        role: 'MANAGER',
        token,
        expiresAt,
      },
    });

    // Mark request approved
    await fastify.prisma.accessRequest.update({
      where: { id },
      data: { status: 'APPROVED', approvedAt: new Date(), tenantId: tenant.id },
    });

    emailService.sendAccessApproved(accessRequest.email, accessRequest.name, accessRequest.businessName, token).catch((err) => {
      logger.warn('access_request:approve_email_failed', { error: err.message });
    });

    return reply.send({ success: true, tenantId: tenant.id, inviteExpiresAt: expiresAt });
  });

  // POST /:id/reject
  fastify.post('/:id/reject', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'SUPER_ADMIN') {
      return reply.status(403).send({ error: 'Super admin access required' });
    }

    const { id } = request.params as { id: string };
    const accessRequest = await fastify.prisma.accessRequest.findUnique({ where: { id } });

    if (!accessRequest) {
      return reply.status(404).send({ error: 'Request not found' });
    }
    if (accessRequest.status !== 'PENDING') {
      return reply.status(409).send({ error: `Request already ${accessRequest.status.toLowerCase()}` });
    }

    await fastify.prisma.accessRequest.update({
      where: { id },
      data: { status: 'REJECTED', rejectedAt: new Date() },
    });

    return reply.send({ success: true });
  });
}
