// BoliFlow API — Users Module
// Team member management: list, update role, activate/deactivate, and 4-digit cashier PINs.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(['SUPER_ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'KITCHEN']).optional(),
  active: z.boolean().optional(),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits').optional().nullable(),
});

const setPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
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
        pin: true,
      },
    });

    return users.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      active: u.active,
      createdAt: u.createdAt,
      tenantId: u.tenantId,
      hasPin: !!u.pin,
    }));
  });

  // PUT /api/users/:id/pin — set or update 4-digit cashier PIN
  fastify.put('/:id/pin', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_users')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = setPinSchema.parse(request.body);

    const role = request.user.role;
    const where = role === 'SUPER_ADMIN'
      ? { id }
      : { id, tenantId: request.tenantId };

    const hashedPin = await bcrypt.hash(body.pin, 10);
    const updated = await fastify.prisma.user.updateMany({
      where,
      data: { pin: hashedPin },
    });

    if (updated.count === 0) {
      return reply.status(404).send({ error: 'User not found' });
    }

    return { success: true, message: '4-digit PIN updated successfully' };
  });

  // PUT /api/users/:id — update name/role/active/pin
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_users')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateUserSchema.parse(request.body);

    const role = request.user.role;
    const where = role === 'SUPER_ADMIN'
      ? { id }
      : { id, tenantId: request.tenantId };

    const updateData: any = { ...body };
    if (body.pin) {
      updateData.pin = await bcrypt.hash(body.pin, 10);
    } else if (body.pin === null) {
      updateData.pin = null;
    }

    const updated = await fastify.prisma.user.updateMany({
      where,
      data: updateData,
    });

    if (updated.count === 0) {
      return reply.status(404).send({ error: 'User not found' });
    }

    const user = await fastify.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, active: true, tenantId: true, pin: true },
    });

    return user ? {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
      tenantId: user.tenantId,
      hasPin: !!user.pin,
    } : null;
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
