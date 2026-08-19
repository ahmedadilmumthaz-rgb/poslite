// BoliFlow API — Shifts Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const openShiftSchema = z.object({
  outletId: z.string().uuid(),
  counterName: z.string().default('Register 01'),
  openingFloat: z.number().min(0),
});

const closeShiftSchema = z.object({
  closingFloat: z.number().min(0),
  notes: z.string().optional(),
});

export async function shiftRoutes(fastify: FastifyInstance) {
  // GET /api/shifts/current
  fastify.get('/current', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const shift = await fastify.prisma.shift.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: request.user.id,
        status: 'OPEN',
      },
      include: { outlet: true },
    });

    return shift || null;
  });

  // GET /api/shifts
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const shifts = await fastify.prisma.shift.findMany({
      where: { tenantId: request.tenantId },
      include: { outlet: true, user: { select: { id: true, name: true } } },
      orderBy: { openedAt: 'desc' },
    });

    return shifts;
  });

  // POST /api/shifts/open
  fastify.post('/open', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_shifts')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = openShiftSchema.parse(request.body);

    // Check if user already has an open shift
    const existingShift = await fastify.prisma.shift.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: request.user.id,
        status: 'OPEN',
      },
    });

    if (existingShift) {
      return reply.status(400).send({ error: 'You already have an open shift' });
    }

    const shift = await fastify.prisma.shift.create({
      data: {
        tenantId: request.tenantId,
        outletId: body.outletId,
        userId: request.user.id,
        cashierName: request.user.email, // TODO: Get from user profile
        counterName: body.counterName,
        openingFloat: body.openingFloat,
      },
      include: { outlet: true },
    });

    return reply.status(201).send(shift);
  });

  // POST /api/shifts/close
  fastify.post('/close', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_shifts')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = closeShiftSchema.parse(request.body);

    const shift = await fastify.prisma.shift.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: request.user.id,
        status: 'OPEN',
      },
    });

    if (!shift) {
      return reply.status(404).send({ error: 'No open shift found' });
    }

    const variance = body.closingFloat - Number(shift.openingFloat);

    const closedShift = await fastify.prisma.shift.update({
      where: { id: shift.id },
      data: {
        status: 'CLOSED',
        closingFloat: body.closingFloat,
        variance,
        notes: body.notes,
        closedAt: new Date(),
      },
      include: { outlet: true },
    });

    return closedShift;
  });
}
