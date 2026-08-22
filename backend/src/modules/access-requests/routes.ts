// BoliFlow API — Access Requests Module
// Public access requests + SUPER_ADMIN approval/rejection.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { emailService } from '../../services/email';
import { logger } from '../../utils/logger';

const submitSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email(),
  businessName: z.string().min(1, 'Business name is required'),
  phone: z.string().optional(),
});

async function generateUniqueSlug(prisma: any, name: string): Promise<string> {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'store';
  let slug = base;
  let i = 1;
  while (await prisma.tenant.findUnique({ where: { slug } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

async function isFlagged(prisma: any, email: string): Promise<{ flagged: boolean; flagReason: string | null }> {
  const existingUser = await prisma.user.findUnique({
    where: { email },
    include: { tenant: true },
  });

  if (!existingUser) return { flagged: false, flagReason: null };

  if (existingUser.active === false) {
    return { flagged: true, flagReason: 'Account was previously removed' };
  }

  const status = existingUser.tenant?.status;
  if (status === 'SUSPENDED' || status === 'CANCELLED') {
    return { flagged: true, flagReason: 'Account was previously suspended' };
  }

  return { flagged: false, flagReason: null };
}

// ── Public routes (registered at /api/access-requests) ──
export async function accessRequestRoutes(fastify: FastifyInstance) {
  fastify.post('/', {
    config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = submitSchema.parse(request.body);

    // Check for an existing pending request from this email
    const existing = await fastify.prisma.accessRequest.findFirst({
      where: { email: body.email, status: 'PENDING' },
    });
    if (existing) {
      return reply.status(409).send({ error: 'A request is already pending for this email' });
    }

    // Flag if this email was previously removed/suspended
    const { flagged, flagReason } = await isFlagged(fastify.prisma, body.email);

    const accessRequest = await fastify.prisma.accessRequest.create({
      data: {
        name: body.name,
        email: body.email,
        businessName: body.businessName,
        phone: body.phone || null,
        flagged,
        flagReason,
      },
    });

    logger.auth({ action: 'access_request_submitted', userId: body.email, ip: request.ip });

    emailService.sendAccessRequestReceived(body.email, body.name, body.businessName).catch(() => {});

    return reply.status(201).send({ id: accessRequest.id, message: 'Request received' });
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

    // Create tenant + default outlet
    const slug = await generateUniqueSlug(fastify.prisma, accessRequest.businessName);
    const tenant = await fastify.prisma.tenant.create({
      data: {
        name: accessRequest.businessName,
        slug,
        plan: 'FREE',
        status: 'TRIALING',
        outlets: {
          create: { name: `${accessRequest.businessName} - Main`, code: `${slug}-01` },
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
