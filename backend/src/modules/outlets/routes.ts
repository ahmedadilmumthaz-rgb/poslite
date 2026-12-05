// BoliFlow API — Outlets Module
// List/manage tenant outlets.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { getPlan, getPlanLimits } from '../../config/plans';

export async function outletRoutes(fastify: FastifyInstance) {
  // GET /api/outlets
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const outlets = await fastify.prisma.outlet.findMany({
      where: { tenantId: request.tenantId },
      orderBy: { createdAt: 'asc' },
    });

    return outlets;
  });

  // POST /api/outlets
  const createOutletSchema = z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    address: z.string().optional(),
    phone: z.string().optional(),
    bankAccountName: z.string().optional(),
    bankAccountNumber: z.string().optional(),
    active: z.boolean().optional(),
  });

  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_settings')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createOutletSchema.parse(request.body);

    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id: request.tenantId, deletedAt: null },
      select: { plan: true },
    });
    const limits = getPlanLimits(tenant?.plan);
    if (limits.outlets !== null) {
      const count = await fastify.prisma.outlet.count({ where: { tenantId: request.tenantId } });
      if (count >= limits.outlets) {
        return reply.status(403).send({
          error: 'Plan limit reached',
          code: 'PLAN_LIMIT_OUTLETS',
          message: `Your ${getPlan(tenant?.plan).label} plan allows ${limits.outlets} outlet(s). Upgrade to add more.`,
        });
      }
    }

    const outlet = await fastify.prisma.outlet.create({
      data: {
        tenantId: request.tenantId,
        name: body.name,
        code: body.code,
        address: body.address || null,
        phone: body.phone || null,
        bankAccountName: body.bankAccountName || null,
        bankAccountNumber: body.bankAccountNumber || null,
      },
    });

    return reply.status(201).send(outlet);
  });

  // PUT /api/outlets/:id
  const updateOutletSchema = createOutletSchema.partial();

  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_settings')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateOutletSchema.parse(request.body);

    const outlet = await fastify.prisma.outlet.updateMany({
      where: { id, tenantId: request.tenantId },
      data: body,
    });

    if (outlet.count === 0) {
      return reply.status(404).send({ error: 'Outlet not found' });
    }

    return await fastify.prisma.outlet.findUnique({ where: { id } });
  });

  // DELETE /api/outlets/:id
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_settings')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const outlet = await fastify.prisma.outlet.deleteMany({
      where: { id, tenantId: request.tenantId },
    });

    if (outlet.count === 0) {
      return reply.status(404).send({ error: 'Outlet not found' });
    }

    return { success: true };
  });
}
