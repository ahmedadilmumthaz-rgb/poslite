// BoliFlow API — Orders Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';

const orderItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  price: z.number().positive(),
  notes: z.string().optional(),
  modifiers: z.array(z.object({
    name: z.string(),
    price: z.number(),
  })).optional(),
});

const createOrderSchema = z.object({
  outletId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  orderType: z.enum(['TAKEOUT', 'DINE_IN', 'DELIVERY']).default('TAKEOUT'),
  items: z.array(orderItemSchema).min(1),
  discount: z.number().min(0).default(0),
  notes: z.string().optional(),
  payments: z.array(z.object({
    method: z.enum(['CASH', 'CARD', 'QR_PAY', 'BANK_TRANSFER', 'OTHER']),
    amount: z.number().positive(),
    reference: z.string().optional(),
  })).min(1),
});

export async function orderRoutes(fastify: FastifyInstance) {
  // GET /api/orders
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { status, from, to } = request.query as {
      status?: string;
      from?: string;
      to?: string;
    };

    const where: any = { tenantId: request.tenantId };

    if (status) {
      where.status = status.toUpperCase();
    }

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const orders = await fastify.prisma.order.findMany({
      where,
      include: {
        items: {
          include: { product: true },
        },
        payments: true,
        customer: true,
        outlet: true,
        cashier: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders;
  });

  // GET /api/orders/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const order = await fastify.prisma.order.findFirst({
      where: { id, tenantId: request.tenantId },
      include: {
        items: {
          include: { product: true },
        },
        payments: true,
        customer: true,
        outlet: true,
        cashier: { select: { id: true, name: true } },
      },
    });

    if (!order) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    return order;
  });

  // POST /api/orders
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_orders')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createOrderSchema.parse(request.body);

    // Generate order number
    const orderCount = await fastify.prisma.order.count({
      where: { tenantId: request.tenantId },
    });
    const orderNo = `ORD-${String(orderCount + 1).padStart(6, '0')}`;

    // Calculate totals
    const subtotal = body.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const taxRate = 0.1; // TODO: Get from tenant settings
    const tax = (subtotal - body.discount) * taxRate;
    const total = subtotal - body.discount + tax;

    // Create order with items and payments in a transaction
    const order = await fastify.prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          tenantId: request.tenantId,
          outletId: body.outletId || undefined,
          customerId: body.customerId || undefined,
          cashierId: request.user.id,
          orderNo,
          orderType: body.orderType,
          subtotal,
          discount: body.discount,
          tax,
          total,
          notes: body.notes,
          items: {
            create: body.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: item.price,
              total: item.price * item.quantity,
              notes: item.notes,
              modifiers: item.modifiers || undefined,
            })),
          },
          payments: {
            create: body.payments.map((payment) => ({
              method: payment.method,
              amount: payment.amount,
              reference: payment.reference,
            })),
          },
        },
        include: {
          items: { include: { product: true } },
          payments: true,
        },
      });

      return newOrder;
    });

    return reply.status(201).send(order);
  });

  // PUT /api/orders/:id/status
  fastify.put('/:id/status', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_orders')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const { status } = request.body as { status: OrderStatus };

    const validStatuses: OrderStatus[] = ['NEW', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'REFUNDED'];
    if (!validStatuses.includes(status)) {
      return reply.status(400).send({ error: 'Invalid status' });
    }

    const order = await fastify.prisma.order.updateMany({
      where: { id, tenantId: request.tenantId },
      data: { status },
    });

    if (order.count === 0) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    return await fastify.prisma.order.findUnique({ where: { id } });
  });

  // POST /api/orders/:id/pay
  fastify.post('/:id/pay', {
    preHandler: [fastify.authenticate, fastify.requirePermission('process_payments')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const { method, amount, reference } = request.body as {
      method: string;
      amount: number;
      reference?: string;
    };

    const payment = await fastify.prisma.payment.create({
      data: {
        orderId: id,
        method: method as any,
        amount,
        reference,
      },
    });

    return reply.status(201).send(payment);
  });

  // POST /api/orders/:id/refund
  fastify.post('/:id/refund', {
    preHandler: [fastify.authenticate, fastify.requirePermission('refund_orders')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const { reason } = request.body as { reason?: string };

    const order = await fastify.prisma.$transaction(async (tx) => {
      // Update order status
      await tx.order.update({
        where: { id },
        data: { status: 'REFUNDED' },
      });

      // Create refund payment
      const originalOrder = await tx.order.findUnique({
        where: { id },
        include: { payments: true },
      });

      if (!originalOrder) {
        throw new Error('Order not found');
      }

      // Create negative payment for refund
      await tx.payment.create({
        data: {
          orderId: id,
          method: originalOrder.payments[0]?.method || 'CASH',
          amount: -originalOrder.total,
          status: 'REFUNDED',
          reference: reason || 'Refund',
        },
      });

      return originalOrder;
    });

    return { success: true, order };
  });
}
