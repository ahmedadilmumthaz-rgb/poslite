// BoliFlow API — Gift Cards & Stored-Value Engine
// Manages digital and physical gift cards, balance tracking, issuance, reload, and redemption

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';

const issueGiftCardSchema = z.object({
  cardNumber: z.string().min(4, 'Card number must be at least 4 characters').optional(),
  pin: z.string().max(8).optional().nullable(),
  initialBalance: z.number().positive('Initial balance must be greater than zero'),
  recipientName: z.string().max(100).optional().nullable(),
  recipientEmail: z.string().email().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

const reloadGiftCardSchema = z.object({
  amount: z.number().positive('Reload amount must be greater than zero'),
  notes: z.string().max(500).optional().nullable(),
});

const redeemGiftCardSchema = z.object({
  amount: z.number().positive('Redemption amount must be greater than zero'),
  orderId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

function generateCardNumber(): string {
  const chars = '0123456789';
  let segment1 = '';
  let segment2 = '';
  for (let i = 0; i < 4; i++) {
    segment1 += chars.charAt(Math.floor(Math.random() * chars.length));
    segment2 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GC-${segment1}-${segment2}`;
}

export async function giftCardRoutes(fastify: FastifyInstance) {
  // ── GET /api/gift-cards — List Tenant Gift Cards & Metrics ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { status, search, limit, offset } = request.query as {
      status?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };

    const where: Prisma.GiftCardWhereInput = { tenantId: request.tenantId };

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { cardNumber: { contains: search, mode: 'insensitive' } },
        { recipientName: { contains: search, mode: 'insensitive' } },
        { recipientEmail: { contains: search, mode: 'insensitive' } },
      ];
    }

    const take = limit ? Math.min(Math.max(parseInt(limit, 10), 1), 100) : 50;
    const skip = offset ? Math.max(parseInt(offset, 10), 0) : 0;

    const [giftCards, total] = await Promise.all([
      fastify.prisma.giftCard.findMany({
        where,
        include: {
          transactions: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      fastify.prisma.giftCard.count({ where }),
    ]);

    // Compute summary metrics for active tenant gift cards
    const allActive = await fastify.prisma.giftCard.findMany({
      where: { tenantId: request.tenantId, status: 'ACTIVE' },
      select: { currentBalance: true },
    });

    const totalLiability = allActive.reduce((sum, c) => sum + Number(c.currentBalance), 0);

    return {
      giftCards,
      total,
      metrics: {
        activeCardsCount: allActive.length,
        totalLiability: Math.round(totalLiability * 100) / 100,
      },
    };
  });

  // ── GET /api/gift-cards/lookup/:cardNumber — Fast Balance Check for Checkout ──
  fastify.get('/lookup/:cardNumber', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { cardNumber } = request.params as { cardNumber: string };

    const card = await fastify.prisma.giftCard.findFirst({
      where: {
        tenantId: request.tenantId,
        cardNumber: { equals: cardNumber.trim(), mode: 'insensitive' },
      },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 3,
        },
      },
    });

    if (!card) {
      return reply.status(404).send({ message: 'Gift card not found' });
    }

    if (card.status !== 'ACTIVE' && Number(card.currentBalance) <= 0) {
      return reply.status(400).send({
        message: `Gift card is ${card.status.toLowerCase()} with zero balance`,
        card,
      });
    }

    if (card.expiryDate && new Date(card.expiryDate) < new Date()) {
      return reply.status(400).send({
        message: 'Gift card has expired',
        card,
      });
    }

    return { card };
  });

  // ── POST /api/gift-cards — Issue New Gift Card ──
  fastify.post('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = issueGiftCardSchema.parse(request.body);

    const cardNumber = body.cardNumber ? body.cardNumber.trim().toUpperCase() : generateCardNumber();

    // Verify card number uniqueness for this tenant
    const existing = await fastify.prisma.giftCard.findFirst({
      where: { tenantId: request.tenantId, cardNumber },
    });

    if (existing) {
      return reply.status(409).send({ message: `Card number ${cardNumber} already exists` });
    }

    const giftCard = await fastify.prisma.$transaction(async (tx) => {
      const card = await tx.giftCard.create({
        data: {
          tenantId: request.tenantId,
          cardNumber,
          pin: body.pin || null,
          initialBalance: new Prisma.Decimal(body.initialBalance),
          currentBalance: new Prisma.Decimal(body.initialBalance),
          status: 'ACTIVE',
          recipientName: body.recipientName || null,
          recipientEmail: body.recipientEmail || null,
          expiryDate: body.expiryDate ? new Date(body.expiryDate) : null,
        },
      });

      await tx.giftCardTransaction.create({
        data: {
          giftCardId: card.id,
          type: 'ISSUE',
          amount: new Prisma.Decimal(body.initialBalance),
          balanceAfter: new Prisma.Decimal(body.initialBalance),
          notes: body.notes || 'Initial card issuance',
        },
      });

      return card;
    });

    const fullCard = await fastify.prisma.giftCard.findUnique({
      where: { id: giftCard.id },
      include: { transactions: true },
    });

    return reply.status(201).send(fullCard);
  });

  // ── POST /api/gift-cards/:id/reload — Add Balance ──
  fastify.post('/:id/reload', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = reloadGiftCardSchema.parse(request.body);

    const card = await fastify.prisma.giftCard.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!card) {
      return reply.status(404).send({ message: 'Gift card not found' });
    }

    const newBalance = Number(card.currentBalance) + body.amount;

    const updated = await fastify.prisma.$transaction(async (tx) => {
      const c = await tx.giftCard.update({
        where: { id: card.id },
        data: {
          currentBalance: new Prisma.Decimal(newBalance),
          status: 'ACTIVE', // Reactivate if depleted
        },
      });

      await tx.giftCardTransaction.create({
        data: {
          giftCardId: c.id,
          type: 'RELOAD',
          amount: new Prisma.Decimal(body.amount),
          balanceAfter: new Prisma.Decimal(newBalance),
          notes: body.notes || 'Balance reload',
        },
      });

      return c;
    });

    return reply.send(updated);
  });

  // ── POST /api/gift-cards/:id/redeem — Deduct Balance on Checkout ──
  fastify.post('/:id/redeem', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = redeemGiftCardSchema.parse(request.body);

    const card = await fastify.prisma.giftCard.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!card) {
      return reply.status(404).send({ message: 'Gift card not found' });
    }

    if (card.status !== 'ACTIVE') {
      return reply.status(400).send({ message: `Gift card is not active (Status: ${card.status})` });
    }

    const currentBal = Number(card.currentBalance);
    if (currentBal < body.amount) {
      return reply.status(400).send({
        message: `Insufficient gift card balance. Available: $${currentBal.toFixed(2)}, Requested: $${body.amount.toFixed(2)}`,
        currentBalance: currentBal,
      });
    }

    const newBalance = Math.round((currentBal - body.amount) * 100) / 100;

    const updated = await fastify.prisma.$transaction(async (tx) => {
      const c = await tx.giftCard.update({
        where: { id: card.id },
        data: {
          currentBalance: new Prisma.Decimal(newBalance),
          status: newBalance <= 0 ? 'DEPLETED' : 'ACTIVE',
        },
      });

      await tx.giftCardTransaction.create({
        data: {
          giftCardId: c.id,
          type: 'REDEEM',
          amount: new Prisma.Decimal(body.amount),
          balanceAfter: new Prisma.Decimal(newBalance),
          orderId: body.orderId || null,
          notes: body.notes || (body.orderId ? `Redemption for Order #${body.orderId}` : 'Checkout redemption'),
        },
      });

      return c;
    });

    return reply.send(updated);
  });

  // ── DELETE /api/gift-cards/:id — Void or Deactivate Card ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const card = await fastify.prisma.giftCard.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!card) {
      return reply.status(404).send({ message: 'Gift card not found' });
    }

    await fastify.prisma.giftCard.update({
      where: { id: card.id },
      data: { status: 'SUSPENDED' },
    });

    return reply.send({ success: true, message: 'Gift card suspended' });
  });
}
