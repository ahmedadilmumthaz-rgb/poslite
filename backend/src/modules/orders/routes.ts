// BoliFlow API — Orders Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';
import { normalizePaymentMethod } from '../customers/routes';
import { emailService } from '../../services/email';
import { sseService } from '../../services/sse.service';

const orderItemSchema = z.object({
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  variantName: z.string().optional().nullable(),
  quantity: z.number().positive(),
  price: z.number().min(0),
  name: z.string().optional(),
  notes: z.string().optional(),
  modifiers: z.union([z.string(), z.array(z.any())]).optional(),
});

const orderPaymentSchema = z.object({
  method: z.string().min(1),
  amount: z.number().min(0),
  reference: z.string().optional(),
  notes: z.string().optional(),
  paidAt: z.string().optional(),
});

const createOrderSchema = z.object({
  outletId: z.string().optional(),
  customerId: z.string().optional(),
  orderType: z.enum(['TAKEOUT', 'DINE_IN', 'DELIVERY']).default('TAKEOUT'),
  tableId: z.string().optional().nullable(),
  tableName: z.string().optional().nullable(),
  items: z.array(orderItemSchema).min(1),
  discount: z.number().min(0).default(0),
  tip: z.number().min(0).default(0),
  notes: z.string().optional(),
  payments: z.array(orderPaymentSchema).min(1),
  deliveryAddress: z.string().optional().nullable(),
  deliveryNotes: z.string().optional().nullable(),
  deliveryFee: z.number().min(0).optional().default(0),
  deliveryStatus: z.string().optional().default('PENDING_DISPATCH'),
  driverId: z.string().optional().nullable(),
  driverName: z.string().optional().nullable(),
  isRush: z.boolean().optional().default(false),
  priorityNotes: z.string().optional().nullable(),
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

    // Read tax & service charge settings from tenant settings
    let taxRate = 0.1, taxEnabled = true, serviceChargeEnabled = false, serviceChargeRate = 0;
    try {
      const setting = await fastify.prisma.setting.findUnique({
        where: { tenantId: request.tenantId },
      });
      if (setting && setting.value) {
        const val = typeof setting.value === 'object' ? (setting.value as any) : {};
        taxEnabled = val.taxEnabled !== false;
        taxRate = taxEnabled ? ((parseFloat(String(val.taxRate)) || 0) / 100) : 0;
        serviceChargeEnabled = val.serviceChargeEnabled === true;
        serviceChargeRate = parseFloat(String(val.serviceChargeRate)) || 0;
      }
    } catch {
      taxRate = 0.1;
    }

    const taxBase = Math.max(0, subtotal - (body.discount || 0));
    const tax = taxEnabled ? taxBase * taxRate : 0;
    const serviceCharge = (serviceChargeEnabled && serviceChargeRate > 0)
      ? subtotal * (serviceChargeRate / 100)
      : 0;
    const tip = body.tip || 0;
    const deliveryFee = body.orderType === 'DELIVERY' ? (body.deliveryFee || 0) : 0;
    const total = taxBase + tax + serviceCharge + tip + deliveryFee;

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

    // Customer-account (credit) sales must reference a customer on file
    const normalizedPayments = body.payments.map((payment) => ({
      ...payment,
      method: normalizePaymentMethod(payment.method),
    }));
    const usesAccount = normalizedPayments.some((p) => p.method === 'ACCOUNT');
    if (usesAccount && !validCustomerId) {
      return reply.status(400).send({ error: 'Customer account payments require a valid customerId' });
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
          tableId: body.tableId || null,
          tableName: body.tableName || null,
          subtotal,
          discount: body.discount,
          tax,
          serviceCharge,
          tip: body.tip || 0,
          deliveryAddress: body.deliveryAddress || null,
          deliveryNotes: body.deliveryNotes || null,
          deliveryFee: body.deliveryFee || 0,
          deliveryStatus: body.orderType === 'DELIVERY' ? (body.deliveryStatus || 'PENDING_DISPATCH') : null,
          driverId: body.driverId || null,
          driverName: body.driverName || null,
          isRush: body.isRush ?? false,
          priorityNotes: body.priorityNotes || null,
          total,
          notes: body.notes,
          items: {
            create: resolvedItems.map((item) => ({
              productId: item.productId,
              variantId: item.variantId || null,
              variantName: item.variantName || null,
              quantity: Math.round(item.quantity),
              price: item.price,
              total: item.price * item.quantity,
              notes: item.notes,
              modifiers: typeof item.modifiers === 'string' ? (item.modifiers ? JSON.parse(item.modifiers) : []) : (item.modifiers || []),
            })),
          },
          payments: {
            create: normalizedPayments.map((payment) => ({
              method: payment.method as any,
              amount: payment.amount,
              reference: payment.reference,
              notes: payment.notes,
              paidAt: payment.paidAt ? new Date(payment.paidAt) : null,
              customerId: payment.method === 'ACCOUNT' ? validCustomerId : null,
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
    fastify.prisma.tenant.updateMany({
      where: { id: request.tenantId, deletedAt: null },
      data: { lastActivityAt: new Date() },
    }).catch(() => {});

    // Real-time broadcast to KDS, registers, and display boards via SSE
    sseService.broadcast(request.tenantId, 'ORDER_CREATED', order);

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

    const updatedOrder = await fastify.prisma.order.findFirst({
      where: {
        tenantId: request.tenantId,
        OR: [
          { id },
          { orderNo: id }
        ]
      },
      include: {
        items: { include: { product: true } },
        payments: true,
      },
    });

    sseService.broadcast(request.tenantId, 'ORDER_STATUS_CHANGED', { id, status, order: updatedOrder });
    return updatedOrder;
  });

  // PUT /api/orders/:id/delivery
  fastify.put('/:id/delivery', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_orders')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = z.object({
      deliveryStatus: z.string().optional(),
      driverId: z.string().optional().nullable(),
      driverName: z.string().optional().nullable(),
      dispatchedAt: z.string().optional().nullable(),
      deliveredAt: z.string().optional().nullable(),
    }).parse(request.body);

    const updated = await fastify.prisma.order.updateMany({
      where: {
        tenantId: request.tenantId,
        OR: [{ id }, { orderNo: id }],
      },
      data: {
        ...(body.deliveryStatus ? { deliveryStatus: body.deliveryStatus } : {}),
        ...(body.driverId !== undefined ? { driverId: body.driverId } : {}),
        ...(body.driverName !== undefined ? { driverName: body.driverName } : {}),
        ...(body.dispatchedAt !== undefined ? { dispatchedAt: body.dispatchedAt ? new Date(body.dispatchedAt) : null } : {}),
        ...(body.deliveredAt !== undefined ? { deliveredAt: body.deliveredAt ? new Date(body.deliveredAt) : null } : {}),
      },
    });

    if (updated.count === 0) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    const updatedDeliveryOrder = await fastify.prisma.order.findFirst({
      where: {
        tenantId: request.tenantId,
        OR: [{ id }, { orderNo: id }],
      },
      include: {
        items: { include: { product: true } },
        payments: true,
      },
    });

    sseService.broadcast(request.tenantId, 'ORDER_DELIVERY_CHANGED', updatedDeliveryOrder);
    return updatedDeliveryOrder;
  });

  // POST /api/orders/:id/pay
  fastify.post('/:id/pay', {
    preHandler: [fastify.authenticate, fastify.requirePermission('process_payments')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = z.object({
      method: z.string().min(1),
      amount: z.coerce.number().positive('Amount must be greater than 0'),
      reference: z.string().optional(),
      notes: z.string().optional(),
      paidAt: z.string().optional(),
    }).parse(request.body);

    const order = await fastify.prisma.order.findFirst({
      where: {
        tenantId: request.tenantId,
        OR: [{ id }, { orderNo: id }],
      },
    });
    if (!order) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    const payment = await fastify.prisma.payment.create({
      data: {
        orderId: order.id,
        customerId: normalizePaymentMethod(body.method) === 'ACCOUNT' ? order.customerId : null,
        method: normalizePaymentMethod(body.method) as any,
        amount: Math.round(Number(body.amount) * 100) / 100,
        reference: body.reference || null,
        notes: body.notes || null,
        paidAt: body.paidAt ? new Date(body.paidAt) : new Date(),
      },
    });

    return reply.status(201).send(payment);
  });

  // POST /api/orders/:id/refund — Full or Line-Item Partial Refund
  fastify.post('/:id/refund', {
    preHandler: [fastify.authenticate, fastify.requirePermission('refund_orders')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = z.object({
      reason: z.string().optional(),
      restock: z.boolean().default(true),
      items: z.array(z.object({
        itemId: z.string().optional(),
        productId: z.string(),
        variantId: z.string().optional().nullable(),
        quantity: z.number().min(1),
        amount: z.number().min(0).optional(),
      })).optional(),
    }).parse(request.body || {});

    const scope = {
      tenantId: request.tenantId,
      OR: [{ id }, { orderNo: id }],
    };

    const originalOrder = await fastify.prisma.order.findFirst({
      where: scope,
      include: { payments: true, items: { include: { product: true } } },
    });
    if (!originalOrder) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    if (originalOrder.status === 'REFUNDED') {
      return reply.status(409).send({ error: 'Order has already been fully refunded' });
    }

    // Determine refund amount
    let refundAmount = 0;
    const isPartial = Array.isArray(body.items) && body.items.length > 0;

    if (isPartial) {
      refundAmount = body.items!.reduce((sum, it) => {
        if (it.amount !== undefined) return sum + it.amount;
        const originalItem = originalOrder.items.find(oi => oi.id === it.itemId || oi.productId === it.productId);
        const unitPrice = originalItem ? Number(originalItem.price) : 0;
        return sum + (unitPrice * it.quantity);
      }, 0);
    } else {
      const paidAmount = originalOrder.payments
        .filter((p) => p.status !== 'REFUNDED')
        .reduce((sum, p) => sum + Number(p.amount), 0);
      refundAmount = Math.min(Math.max(paidAmount, 0), Number(originalOrder.total));
    }

    const result = await fastify.prisma.$transaction(async (tx) => {
      // If full refund or refund amount covers order total, mark status REFUNDED
      if (!isPartial || refundAmount >= Number(originalOrder.total)) {
        await tx.order.update({
          where: { id: originalOrder.id },
          data: { status: 'REFUNDED' },
        });
      }

      // Create negative payment record
      await tx.payment.create({
        data: {
          orderId: originalOrder.id,
          customerId: originalOrder.customerId,
          method: originalOrder.payments[0]?.method || 'CASH',
          amount: -Math.round(refundAmount * 100) / 100,
          status: 'REFUNDED',
          reference: isPartial ? 'Partial Refund' : 'Refund',
          notes: body.reason || (isPartial ? 'Line-item partial refund' : 'Full order refund'),
          paidAt: new Date(),
        },
      });

      // Restock tracked products
      if (body.restock !== false) {
        const itemsToRestock = isPartial ? body.items! : originalOrder.items.map(it => ({
          productId: it.productId,
          quantity: it.quantity,
          variantId: it.variantId,
        }));

        for (const it of itemsToRestock) {
          const product = await tx.product.findUnique({ where: { id: it.productId } });
          if (!product || !product.trackStock) continue;

          if (it.variantId && Array.isArray(product.variants)) {
            const updatedVariants = (product.variants as any[]).map(v => {
              if (v.id === it.variantId) {
                return { ...v, stock: (Number(v.stock) || 0) + it.quantity };
              }
              return v;
            });
            await tx.product.update({
              where: { id: it.productId },
              data: { variants: updatedVariants },
            });
          } else if (product.stock !== null) {
            await tx.product.update({
              where: { id: it.productId },
              data: { stock: Number(product.stock) + it.quantity },
            });
          }
        }
      }

      return originalOrder;
    });

    return { success: true, refundAmount, order: result };
  });

  // POST /api/orders/:id/email-receipt — Send digital receipt via email
  fastify.post('/:id/email-receipt', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = z.object({
      email: z.string().email('Valid email address required'),
      customerName: z.string().optional(),
    }).parse(request.body || {});

    const order = await fastify.prisma.order.findFirst({
      where: {
        tenantId: request.tenantId,
        OR: [{ id }, { orderNo: id }],
      },
      include: {
        items: { include: { product: true } },
        payments: true,
        customer: true,
        outlet: true,
      },
    });

    if (!order) {
      return reply.status(404).send({ error: 'Order not found' });
    }

    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id: request.tenantId, deletedAt: null },
    });

    const orderData = {
      id: order.id,
      orderNo: order.orderNo,
      orderType: order.orderType,
      tableName: order.tableName,
      timestamp: order.createdAt,
      shopName: order.outlet?.name || tenant?.name || 'BoliFlow Cafe',
      subtotal: Number(order.subtotal),
      discount: Number(order.discount),
      tax: Number(order.tax),
      serviceCharge: Number(order.serviceCharge),
      tip: Number(order.tip),
      total: Number(order.total),
      paymentMethod: order.payments[0]?.method || 'CASH',
      items: order.items.map(it => ({
        name: it.product?.name || 'Item',
        variantName: it.variantName,
        quantity: it.quantity,
        price: Number(it.price),
        total: Number(it.total),
        modifiers: it.modifiers,
        notes: it.notes,
      })),
      loyaltyPointsBalance: order.customer?.loyaltyPts,
    };

    const sendResult = await emailService.sendDigitalReceipt(
      body.email,
      body.customerName || order.customer?.name || 'Valued Customer',
      orderData
    );

    return {
      success: sendResult.success,
      email: body.email,
      messageId: sendResult.messageId,
      error: sendResult.error,
    };
  });
}
