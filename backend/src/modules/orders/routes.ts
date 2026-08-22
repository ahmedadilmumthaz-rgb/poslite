// BoliFlow API — Orders Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';

const orderItemSchema = z.object({
  productId: z.string(),
  quantity: z.number().positive(),
  price: z.number().min(0),
  name: z.string().optional(),
  notes: z.string().optional(),
  modifiers: z.union([z.string(), z.array(z.any())]).optional(),
});

const createOrderSchema = z.object({
  outletId: z.string().optional(),
  customerId: z.string().optional(),
  orderType: z.enum(['TAKEOUT', 'DINE_IN', 'DELIVERY']).default('TAKEOUT'),
  items: z.array(orderItemSchema).min(1),
  discount: z.number().min(0).default(0),
  notes: z.string().optional(),
  payments: z.array(z.object({
    method: z.string(),
    amount: z.number().min(0),
    reference: z.string().optional(),
  })).min(1),
});

const mapPaymentMethod = (m: string) => {
  const upper = String(m || '').toUpperCase();
  if (upper === 'CASH') return 'CASH';
  if (upper === 'CARD') return 'CARD';
  if (upper === 'QR' || upper === 'QR_PAY' || upper === 'QRPAY') return 'QR_PAY';
  if (upper === 'BANK_TRANSFER' || upper === 'TRANSFER') return 'BANK_TRANSFER';
  return 'OTHER';
};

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
      where: {
        tenantId: request.tenantId,
        OR: [
          { id },
          { orderNo: id }
        ]
      },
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
    
    // Read tax rate from tenant settings
    let taxRate = 0.1;
    try {
      const taxSetting = await fastify.prisma.setting.findUnique({
        where: { tenantId: request.tenantId },
      });
      if (taxSetting && taxSetting.value) {
        const val = typeof taxSetting.value === 'object' ? (taxSetting.value as any).taxRate : taxSetting.value;
        taxRate = parseFloat(String(val)) / 100 || 0.1;
      }
    } catch {
      // fallback to 10%
    }
    
    const tax = (subtotal - (body.discount || 0)) * taxRate;
    const total = subtotal - body.discount + tax;

    // Resolve valid outletId
    let validOutletId: string | undefined = undefined;
    if (body.outletId) {
      const existingOutlet = await fastify.prisma.outlet.findFirst({
        where: { id: body.outletId, tenantId: request.tenantId }
      });
      if (existingOutlet) validOutletId = existingOutlet.id;
    }
    if (!validOutletId) {
      const anyOutlet = await fastify.prisma.outlet.findFirst({
        where: { tenantId: request.tenantId }
      });
      if (anyOutlet) validOutletId = anyOutlet.id;
    }

    // Resolve valid customerId
    let validCustomerId: string | undefined = undefined;
    if (body.customerId) {
      const existingCustomer = await fastify.prisma.customer.findFirst({
        where: { id: body.customerId, tenantId: request.tenantId }
      });
      if (existingCustomer) validCustomerId = existingCustomer.id;
    }

    // Resolve valid cashierId
    let validCashierId = request.user?.id;
    if (validCashierId) {
      const existingUser = await fastify.prisma.user.findFirst({
        where: { id: validCashierId }
      });
      if (!existingUser) {
        const anyUser = await fastify.prisma.user.findFirst({
          where: { tenantId: request.tenantId }
        });
        if (anyUser) validCashierId = anyUser.id;
      }
    }

    // Ensure valid DB product IDs for each item
    const resolvedItems: any[] = [];
    for (const item of body.items) {
      let dbProductId = item.productId;
      let existingProduct = await fastify.prisma.product.findFirst({
        where: {
          tenantId: request.tenantId,
          OR: [
            { id: item.productId },
            { name: item.name || '' }
          ]
        }
      });

      if (!existingProduct) {
        try {
          existingProduct = await fastify.prisma.product.create({
            data: {
              tenantId: request.tenantId,
              name: item.name || 'Menu Item',
              price: item.price || 0,
              active: true
            }
          });
        } catch {
          existingProduct = await fastify.prisma.product.findFirst({
            where: { tenantId: request.tenantId }
          });
        }
      }

      if (existingProduct) {
        dbProductId = existingProduct.id;
      }

      resolvedItems.push({
        ...item,
        productId: dbProductId
      });
    }

    // Create order with items and payments in a transaction
    const order = await fastify.prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          tenantId: request.tenantId,
          outletId: validOutletId,
          customerId: validCustomerId,
          cashierId: validCashierId || request.user.id,
          orderNo,
          orderType: body.orderType,
          subtotal,
          discount: body.discount,
          tax,
          total,
          notes: body.notes,
          items: {
            create: resolvedItems.map((item) => ({
              productId: item.productId,
              quantity: Math.round(item.quantity),
              price: item.price,
              total: item.price * item.quantity,
              notes: item.notes,
              modifiers: typeof item.modifiers === 'string' ? (item.modifiers ? JSON.parse(item.modifiers) : []) : (item.modifiers || []),
            })),
          },
          payments: {
            create: body.payments.map((payment) => ({
              method: mapPaymentMethod(payment.method) as any,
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

    // Track tenant activity (inactivity enforcement)
    fastify.prisma.tenant.update({
      where: { id: request.tenantId },
      data: { lastActivityAt: new Date() },
    }).catch(() => {});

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
      where: {
        tenantId: request.tenantId,
        OR: [
          { id },
          { orderNo: id }
        ]
      },
      data: { status },
    });

    if (order.count === 0) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    return await fastify.prisma.order.findFirst({
      where: {
        tenantId: request.tenantId,
        OR: [
          { id },
          { orderNo: id }
        ]
      }
    });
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
