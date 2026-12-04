// BoliFlow API — Multi-Outlet Stock Transfer Routes
// Enables inter-store stock transfers between central warehouse/roasteries and branch outlets

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';

const transferItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  variantId: z.string().optional().nullable(),
  quantity: z.number().positive('Transfer quantity must be greater than zero'),
});

const createTransferSchema = z.object({
  transferNumber: z.string().optional(),
  sourceOutletId: z.string().min(1, 'Source outlet is required'),
  targetOutletId: z.string().min(1, 'Target destination outlet is required'),
  notes: z.string().max(500).optional(),
  items: z.array(transferItemSchema).min(1, 'At least one item is required in a stock transfer'),
}).refine(data => data.sourceOutletId !== data.targetOutletId, {
  message: 'Source and Target outlets must be different',
  path: ['targetOutletId'],
});

const updateTransferSchema = z.object({
  notes: z.string().max(500).optional(),
  status: z.enum(['DRAFT', 'DISPATCHED', 'RECEIVED', 'CANCELLED']).optional(),
  items: z.array(transferItemSchema).optional(),
});

export async function stockTransferRoutes(fastify: FastifyInstance) {
  // ── GET /api/stock-transfers — List Stock Transfers ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { status, sourceOutletId, targetOutletId, search, limit, offset } = request.query as {
      status?: string;
      sourceOutletId?: string;
      targetOutletId?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };

    const where: Prisma.StockTransferWhereInput = { tenantId: request.tenantId };

    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (sourceOutletId) {
      where.sourceOutletId = sourceOutletId;
    }
    if (targetOutletId) {
      where.targetOutletId = targetOutletId;
    }
    if (search) {
      where.OR = [
        { transferNumber: { contains: search, mode: 'insensitive' } },
        { notes: { contains: search, mode: 'insensitive' } },
      ];
    }

    const take = limit ? Math.min(parseInt(limit, 10), 100) : 50;
    const skip = offset ? parseInt(offset, 10) : 0;

    const [transfers, total] = await Promise.all([
      fastify.prisma.stockTransfer.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          sourceOutlet: { select: { id: true, name: true, code: true } },
          targetOutlet: { select: { id: true, name: true, code: true } },
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true } },
            },
          },
        },
      }),
      fastify.prisma.stockTransfer.count({ where }),
    ]);

    return {
      transfers,
      total,
      limit: take,
      offset: skip,
    };
  });

  // ── GET /api/stock-transfers/:id — Single Stock Transfer ──
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const transfer = await fastify.prisma.stockTransfer.findFirst({
      where: { id, tenantId: request.tenantId },
      include: {
        sourceOutlet: { select: { id: true, name: true, code: true, address: true } },
        targetOutlet: { select: { id: true, name: true, code: true, address: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true, variants: true } },
          },
        },
      },
    });

    if (!transfer) {
      return reply.code(404).send({ error: 'Stock transfer not found' });
    }

    return transfer;
  });

  // ── POST /api/stock-transfers — Create Stock Transfer ──
  fastify.post('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = createTransferSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { sourceOutletId, targetOutletId, notes, items } = parsed.data;

    // Verify outlets belong to tenant
    const [source, target] = await Promise.all([
      fastify.prisma.outlet.findFirst({ where: { id: sourceOutletId, tenantId: request.tenantId } }),
      fastify.prisma.outlet.findFirst({ where: { id: targetOutletId, tenantId: request.tenantId } }),
    ]);

    if (!source || !target) {
      return reply.code(400).send({ error: 'Invalid source or target outlet for this tenant' });
    }

    // Auto-generate transferNumber if omitted
    const transferNumber = parsed.data.transferNumber || `TR-${Date.now().toString().slice(-6)}`;

    const transfer = await fastify.prisma.stockTransfer.create({
      data: {
        tenantId: request.tenantId,
        transferNumber,
        sourceOutletId,
        targetOutletId,
        notes: notes || null,
        status: 'DRAFT',
        items: {
          create: items.map(it => ({
            productId: it.productId,
            variantId: it.variantId || null,
            quantity: new Prisma.Decimal(it.quantity),
          })),
        },
      },
      include: {
        sourceOutlet: { select: { id: true, name: true, code: true } },
        targetOutlet: { select: { id: true, name: true, code: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unit: true } },
          },
        },
      },
    });

    return reply.code(201).send(transfer);
  });

  // ── POST /api/stock-transfers/:id/dispatch — Dispatch Transfer (In-Transit) ──
  fastify.post('/:id/dispatch', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const transfer = await fastify.prisma.stockTransfer.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!transfer) {
      return reply.code(404).send({ error: 'Stock transfer not found' });
    }

    if (transfer.status === 'RECEIVED') {
      return reply.code(400).send({ error: 'Transfer has already been received' });
    }

    const updated = await fastify.prisma.stockTransfer.update({
      where: { id },
      data: {
        status: 'DISPATCHED',
        dispatchedDate: new Date(),
      },
      include: {
        sourceOutlet: true,
        targetOutlet: true,
        items: { include: { product: true } },
      },
    });

    return updated;
  });

  // ── POST /api/stock-transfers/:id/receive — Complete Stock Intake at Destination ──
  fastify.post('/:id/receive', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const transfer = await fastify.prisma.stockTransfer.findFirst({
      where: { id, tenantId: request.tenantId },
      include: { items: true },
    });

    if (!transfer) {
      return reply.code(404).send({ error: 'Stock transfer not found' });
    }

    if (transfer.status === 'RECEIVED') {
      return reply.code(400).send({ error: 'Stock transfer has already been received' });
    }

    // Atomic transaction: mark as received and stamp receivedDate
    const updated = await fastify.prisma.$transaction(async (tx) => {
      return tx.stockTransfer.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          receivedDate: new Date(),
        },
        include: {
          sourceOutlet: true,
          targetOutlet: true,
          items: { include: { product: true } },
        },
      });
    });

    return updated;
  });

  // ── DELETE /api/stock-transfers/:id — Delete Stock Transfer ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const transfer = await fastify.prisma.stockTransfer.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!transfer) {
      return reply.code(404).send({ error: 'Stock transfer not found' });
    }

    if (transfer.status === 'RECEIVED') {
      return reply.code(400).send({ error: 'Cannot delete a received stock transfer' });
    }

    await fastify.prisma.stockTransfer.delete({ where: { id } });
    return { success: true, message: 'Stock transfer deleted' };
  });
}
