// BoliFlow API — Staff Timeclock & Attendance Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const pinSchema = z.object({
  pin: z.string().min(4).max(6),
  notes: z.string().optional(),
});

const breakSchema = z.object({
  pin: z.string().min(4).max(6),
  action: z.enum(['START', 'END']),
});

export async function timeclockRoutes(fastify: FastifyInstance) {
  // Helper to authenticate user by PIN
  async function resolveUserByPin(request: FastifyRequest, pin: string) {
    const user = await fastify.prisma.user.findFirst({
      where: {
        tenantId: request.tenantId,
        pin,
        active: true,
      },
      select: {
        id: true,
        name: true,
        role: true,
      },
    });
    return user;
  }

  // GET /api/timeclock/status — Check current clock-in state
  fastify.get('/status', async (request: FastifyRequest, reply: FastifyReply) => {
    const pin = (request.query as any)?.pin;
    if (!pin) {
      return reply.status(400).send({ error: 'PIN parameter required' });
    }

    const user = await resolveUserByPin(request, pin);
    if (!user) {
      return reply.status(404).send({ error: 'User with this PIN not found' });
    }

    const activeEntry = await fastify.prisma.timeEntry.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: user.id,
        status: { in: ['ACTIVE', 'ON_BREAK'] },
      },
      orderBy: { clockIn: 'desc' },
    });

    return {
      user,
      isClockedIn: !!activeEntry,
      status: activeEntry ? activeEntry.status : 'CLOCKED_OUT',
      entry: activeEntry || null,
    };
  });

  // POST /api/timeclock/clock-in
  fastify.post('/clock-in', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = pinSchema.parse(request.body);
    const user = await resolveUserByPin(request, body.pin);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid PIN' });
    }

    // Check if already clocked in
    const existing = await fastify.prisma.timeEntry.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: user.id,
        status: { in: ['ACTIVE', 'ON_BREAK'] },
      },
    });

    if (existing) {
      return reply.status(400).send({
        error: `User is already clocked in since ${existing.clockIn.toISOString()}`,
        entry: existing,
      });
    }

    const entry = await fastify.prisma.timeEntry.create({
      data: {
        tenantId: request.tenantId,
        userId: user.id,
        clockIn: new Date(),
        status: 'ACTIVE',
        notes: body.notes || null,
      },
    });

    return {
      success: true,
      message: `${user.name} clocked in successfully`,
      user,
      entry,
    };
  });

  // POST /api/timeclock/break
  fastify.post('/break', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = breakSchema.parse(request.body);
    const user = await resolveUserByPin(request, body.pin);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid PIN' });
    }

    const activeEntry = await fastify.prisma.timeEntry.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: user.id,
        status: { in: ['ACTIVE', 'ON_BREAK'] },
      },
      orderBy: { clockIn: 'desc' },
    });

    if (!activeEntry) {
      return reply.status(400).send({ error: 'No active shift found. Please clock in first.' });
    }

    if (body.action === 'START') {
      if (activeEntry.status === 'ON_BREAK') {
        return reply.status(400).send({ error: 'Already on break' });
      }

      const updated = await fastify.prisma.timeEntry.update({
        where: { id: activeEntry.id },
        data: { status: 'ON_BREAK' },
      });

      return {
        success: true,
        message: `${user.name} started break`,
        entry: updated,
      };
    } else {
      // END break
      if (activeEntry.status !== 'ON_BREAK') {
        return reply.status(400).send({ error: 'Not currently on break' });
      }

      // Default estimate 15m break or calculate elapsed break
      const updated = await fastify.prisma.timeEntry.update({
        where: { id: activeEntry.id },
        data: {
          status: 'ACTIVE',
          breakMinutes: activeEntry.breakMinutes + 15,
        },
      });

      return {
        success: true,
        message: `${user.name} resumed shift`,
        entry: updated,
      };
    }
  });

  // POST /api/timeclock/clock-out
  fastify.post('/clock-out', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = pinSchema.parse(request.body);
    const user = await resolveUserByPin(request, body.pin);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid PIN' });
    }

    const activeEntry = await fastify.prisma.timeEntry.findFirst({
      where: {
        tenantId: request.tenantId,
        userId: user.id,
        status: { in: ['ACTIVE', 'ON_BREAK'] },
      },
      orderBy: { clockIn: 'desc' },
    });

    if (!activeEntry) {
      return reply.status(400).send({ error: 'No active shift found to clock out from' });
    }

    const clockOut = new Date();
    const elapsedMs = clockOut.getTime() - activeEntry.clockIn.getTime();
    const elapsedMinutes = Math.max(0, Math.round(elapsedMs / 60000));
    const workedMinutes = Math.max(0, elapsedMinutes - (activeEntry.breakMinutes || 0));

    const updated = await fastify.prisma.timeEntry.update({
      where: { id: activeEntry.id },
      data: {
        clockOut,
        status: 'COMPLETED',
        notes: body.notes ? (activeEntry.notes ? `${activeEntry.notes} | ${body.notes}` : body.notes) : activeEntry.notes,
      },
    });

    return {
      success: true,
      message: `${user.name} clocked out successfully`,
      user,
      entry: updated,
      elapsedMinutes,
      workedMinutes,
      workedHours: Math.round((workedMinutes / 60) * 100) / 100,
    };
  });

  // GET /api/timeclock/entries — List timesheets for reporting
  fastify.get('/entries', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { from, to, userId } = request.query as { from?: string; to?: string; userId?: string };

    const where: any = {
      tenantId: request.tenantId,
    };

    if (userId) {
      where.userId = userId;
    }

    if (from || to) {
      where.clockIn = {};
      if (from) where.clockIn.gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        where.clockIn.lte = toDate;
      }
    }

    const entries = await fastify.prisma.timeEntry.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, role: true, email: true } },
      },
      orderBy: { clockIn: 'desc' },
      take: 200,
    });

    return entries.map(e => {
      const clockOut = e.clockOut || new Date();
      const elapsedMinutes = Math.max(0, Math.round((clockOut.getTime() - e.clockIn.getTime()) / 60000));
      const workedMinutes = Math.max(0, elapsedMinutes - (e.breakMinutes || 0));
      return {
        ...e,
        elapsedMinutes,
        workedMinutes,
        workedHours: Math.round((workedMinutes / 60) * 100) / 100,
      };
    });
  });
}
