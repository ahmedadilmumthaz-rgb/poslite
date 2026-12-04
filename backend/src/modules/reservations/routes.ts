// BoliFlow API — Table Reservation & Booking Engine
// Manages dine-in table reservations, slot scheduling, guest details, deposits, and seating flow

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { sseService } from '../../services/sse.service';

const createReservationSchema = z.object({
  guestName: z.string().min(1, 'Guest name is required'),
  guestPhone: z.string().min(1, 'Phone number is required'),
  guestEmail: z.string().email().optional().nullable(),
  partySize: z.number().int().min(1, 'Party size must be at least 1').default(2),
  tableId: z.string().optional().nullable(),
  tableName: z.string().optional().nullable(),
  reservationDate: z.string().min(1, 'Reservation date is required'),
  startTime: z.string().min(1, 'Start time is required (e.g. 19:30)'),
  durationMinutes: z.number().int().min(15).default(90),
  status: z.enum(['PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).default('CONFIRMED'),
  depositAmount: z.number().min(0).optional().nullable().default(0),
  depositPaid: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().nullable(),
  outletId: z.string().optional().nullable(),
});

const updateReservationSchema = z.object({
  guestName: z.string().min(1).optional(),
  guestPhone: z.string().min(1).optional(),
  guestEmail: z.string().email().optional().nullable(),
  partySize: z.number().int().min(1).optional(),
  tableId: z.string().optional().nullable(),
  tableName: z.string().optional().nullable(),
  reservationDate: z.string().optional(),
  startTime: z.string().optional(),
  durationMinutes: z.number().int().min(15).optional(),
  status: z.enum(['PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
  depositAmount: z.number().min(0).optional().nullable(),
  depositPaid: z.boolean().optional(),
  notes: z.string().max(500).optional().nullable(),
  outletId: z.string().optional().nullable(),
  seatedAt: z.string().datetime().optional().nullable(),
});

export async function reservationRoutes(fastify: FastifyInstance) {
  // ── GET /api/reservations — List Reservations ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { date, status, tableId, search } = request.query as {
      date?: string;
      status?: string;
      tableId?: string;
      search?: string;
    };

    const where: Prisma.ReservationWhereInput = { tenantId: request.tenantId };

    if (date) {
      const startOfDay = new Date(date);
      startOfDay.setUTCHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setUTCHours(23, 59, 59, 999);
      where.reservationDate = {
        gte: startOfDay,
        lte: endOfDay,
      };
    }

    if (status && status !== 'ALL') {
      where.status = status as any;
    }

    if (tableId) {
      where.tableId = tableId;
    }

    if (search) {
      where.OR = [
        { guestName: { contains: search, mode: 'insensitive' } },
        { guestPhone: { contains: search, mode: 'insensitive' } },
        { notes: { contains: search, mode: 'insensitive' } },
      ];
    }

    const reservations = await fastify.prisma.reservation.findMany({
      where,
      orderBy: [{ reservationDate: 'asc' }, { startTime: 'asc' }],
    });

    return reservations;
  });

  // ── GET /api/reservations/:id — Get Single Reservation ──
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const reservation = await fastify.prisma.reservation.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!reservation) {
      return reply.status(404).send({ error: 'Reservation not found' });
    }

    return reservation;
  });

  // ── POST /api/reservations — Create Table Reservation ──
  fastify.post('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createReservationSchema.parse(request.body);

    const reservation = await fastify.prisma.reservation.create({
      data: {
        tenantId: request.tenantId,
        outletId: body.outletId,
        guestName: body.guestName,
        guestPhone: body.guestPhone,
        guestEmail: body.guestEmail,
        partySize: body.partySize,
        tableId: body.tableId,
        tableName: body.tableName,
        reservationDate: new Date(body.reservationDate),
        startTime: body.startTime,
        durationMinutes: body.durationMinutes,
        status: body.status,
        depositAmount: body.depositAmount != null ? new Prisma.Decimal(body.depositAmount) : new Prisma.Decimal(0),
        depositPaid: body.depositPaid || false,
        notes: body.notes,
      },
    });

    sseService.broadcast(request.tenantId, 'RESERVATION_UPDATED', reservation);
    return reply.status(201).send(reservation);
  });

  // ── PUT /api/reservations/:id — Update Reservation ──
  fastify.put('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateReservationSchema.parse(request.body);

    const existing = await fastify.prisma.reservation.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Reservation not found' });
    }

    const updateData: Prisma.ReservationUpdateInput = {};

    if (body.guestName !== undefined) updateData.guestName = body.guestName;
    if (body.guestPhone !== undefined) updateData.guestPhone = body.guestPhone;
    if (body.guestEmail !== undefined) updateData.guestEmail = body.guestEmail;
    if (body.partySize !== undefined) updateData.partySize = body.partySize;
    if (body.tableId !== undefined) updateData.tableId = body.tableId;
    if (body.tableName !== undefined) updateData.tableName = body.tableName;
    if (body.reservationDate !== undefined) updateData.reservationDate = new Date(body.reservationDate);
    if (body.startTime !== undefined) updateData.startTime = body.startTime;
    if (body.durationMinutes !== undefined) updateData.durationMinutes = body.durationMinutes;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.depositAmount !== undefined) {
      updateData.depositAmount = body.depositAmount != null ? new Prisma.Decimal(body.depositAmount) : new Prisma.Decimal(0);
    }
    if (body.depositPaid !== undefined) updateData.depositPaid = body.depositPaid;
    if (body.notes !== undefined) updateData.notes = body.notes;
    if (body.outletId !== undefined) updateData.outletId = body.outletId;
    if (body.seatedAt !== undefined) updateData.seatedAt = body.seatedAt ? new Date(body.seatedAt) : null;

    const updated = await fastify.prisma.reservation.update({
      where: { id },
      data: updateData,
    });

    sseService.broadcast(request.tenantId, 'RESERVATION_UPDATED', updated);
    return updated;
  });

  // ── PUT /api/reservations/:id/seat — Seat Party at Table ──
  fastify.put('/:id/seat', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const { tableId, tableName } = (request.body as { tableId?: string; tableName?: string }) || {};

    const existing = await fastify.prisma.reservation.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Reservation not found' });
    }

    const seated = await fastify.prisma.reservation.update({
      where: { id },
      data: {
        status: 'SEATED',
        seatedAt: new Date(),
        tableId: tableId !== undefined ? tableId : existing.tableId,
        tableName: tableName !== undefined ? tableName : existing.tableName,
      },
    });

    sseService.broadcast(request.tenantId, 'RESERVATION_UPDATED', seated);
    return seated;
  });

  // ── DELETE /api/reservations/:id — Cancel or Delete Reservation ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const existing = await fastify.prisma.reservation.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Reservation not found' });
    }

    await fastify.prisma.reservation.delete({
      where: { id },
    });

    return { success: true, message: 'Reservation deleted' };
  });
}
