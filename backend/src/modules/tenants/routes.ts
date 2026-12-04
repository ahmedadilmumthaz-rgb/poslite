// BoliFlow API — Tenants Module
// Platform-level tenant directory (SUPER_ADMIN only).

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const updateTenantSchema = z.object({
  name: z.string().min(1).optional(),
  plan: z.enum(['FREE', 'LITE', 'PRO', 'ENTERPRISE']).optional(),
  status: z.enum(['ACTIVE', 'TRIALING', 'SUSPENDED', 'CANCELLED']).optional(),
});

export async function tenantRoutes(fastify: FastifyInstance) {
  // GET /api/tenants — list all tenants with counts
  fastify.get('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_tenants')],
  }, async (request: FastifyRequest) => {
    const tenants = await fastify.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { users: true, outlets: true, orders: true } },
        subscription: { select: { plan: true, status: true } },
      },
    });

    return tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      status: t.status,
      plan: t.subscription?.plan || t.plan,
      createdAt: t.createdAt,
      usersCount: t._count.users,
      outletsCount: t._count.outlets,
      ordersCount: t._count.orders,
    }));
  });

  // GET /api/tenants/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_tenants')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const tenant = await fastify.prisma.tenant.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true, outlets: true, orders: true } },
        subscription: { select: { plan: true, status: true } },
      },
    });

    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      plan: tenant.subscription?.plan || tenant.plan,
      createdAt: tenant.createdAt,
      usersCount: tenant._count.users,
      outletsCount: tenant._count.outlets,
      ordersCount: tenant._count.orders,
    };
  });

  // PUT /api/tenants/:id — update name/plan/status
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_tenants')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateTenantSchema.parse(request.body);

    // Field-level existence check -> 404 instead of Prisma P2025 (500)
    const exists = await fastify.prisma.tenant.findUnique({ where: { id }, select: { id: true } });
    if (!exists) {
      return reply.status(404).send({ error: 'Tenant not found' });
    }

    const tenant = await fastify.prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id },
        data: { name: body.name, status: body.status },
      });

      // Keep the subscription row authoritative for plan — update it when plan changes
      if (body.plan) {
        await tx.subscription.upsert({
          where: { tenantId: id },
          create: { tenantId: id, plan: body.plan, status: 'ACTIVE' },
          update: { plan: body.plan, status: 'ACTIVE', trialEndsAt: null },
        });
      }

      return updated;
    });

    return fastify.prisma.tenant.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true, outlets: true, orders: true } },
        subscription: { select: { plan: true, status: true } },
      },
    }).then((t) => t && {
      id: t.id,
      name: t.name,
      slug: t.slug,
      status: t.status,
      plan: t.subscription?.plan || t.plan,
      createdAt: t.createdAt,
      usersCount: t._count.users,
      outletsCount: t._count.outlets,
      ordersCount: t._count.orders,
    });
  });

  // DELETE /api/tenants/:id — delete tenant (cascade)
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_tenants')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const tenant = await fastify.prisma.tenant.delete({
      where: { id },
    });

    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });

    return { success: true };
  });
}
