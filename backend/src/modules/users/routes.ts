// BoliFlow API — Users Module
// Team member management: list, update role, activate/deactivate.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(['SUPER_ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'KITCHEN']).optional(),
  active: z.boolean().optional(),
});

export async function userRoutes(fastify: FastifyInstance) {
  // GET /api/users — list users (own tenant, or ?tenantId= for SUPER_ADMIN)
  fastify.get('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_users')],
  }, async (request: FastifyRequest) => {
    const query = request.query as { tenantId?: string };
    const role = request.user.role;
    const scopeTenantId = role === 'SUPER_ADMIN' && query.tenantId
      ? query.tenantId
      : request.tenantId;

    const users = await fastify.prisma.user.findMany({
      where: { tenantId: scopeTenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        tenantId: true,
      },
    });

    return users;
  });

  // PUT /api/users/:id — update name/role/active
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_users')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateUserSchema.parse(request.body);

    // Scope: non-SUPER_ADMIN can only manage users in their own tenant
    const role = request.user.role;
    const where = role === 'SUPER_ADMIN'
      ? { id }
      : { id, tenantId: request.tenantId };

    const updated = await fastify.prisma.user.updateMany({
      where,
      data: body,
    });

    if (updated.count === 0) {
      return reply.status(404).send({ error: 'User not found' });
    }

    const user = await fastify.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, active: true, tenantId: true },
    });

    return user;
  });

  // DELETE /api/users/:id — deactivate (soft delete)
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_users')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const role = request.user.role;
    const where = role === 'SUPER_ADMIN'
      ? { id }
      : { id, tenantId: request.tenantId };

    const updated = await fastify.prisma.user.updateMany({
      where,
      data: { active: false },
    });

    if (updated.count === 0) {
      return reply.status(404).send({ error: 'User not found' });
    }

    return { success: true };
  });
}
