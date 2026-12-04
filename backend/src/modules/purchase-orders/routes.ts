// BoliFlow API — Purchase Order & Stock Inward Intake Routes
// Enables vendor PO generation, status tracking, automatic stock replenishment, and P&L expense synchronization.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';

const poItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  variantId: z.string().optional().nullable(),
  quantityOrdered: z.number().positive('Quantity must be greater than zero'),
  unitCost: z.number().min(0, 'Unit cost cannot be negative'),
});

const createPOSchema = z.object({
  supplierId: z.string().optional().nullable(),
  outletId: z.string().optional().nullable(),
  poNumber: z.string().optional(),
  orderDate: z.string().optional(),
  expectedDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional(),
  tax: z.number().min(0).default(0),
  items: z.array(poItemSchema).min(1, 'At least one item is required in a Purchase Order'),
});

const updatePOSchema = z.object({
  supplierId: z.string().optional().nullable(),
  outletId: z.string().optional().nullable(),
  expectedDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional(),
  status: z.enum(['DRAFT', 'ORDERED', 'RECEIVED', 'CANCELLED']).optional(),
  tax: z.number().min(0).optional(),
  items: z.array(poItemSchema).optional(),
});

export async function purchaseOrderRoutes(fastify: FastifyInstance) {
  // ── GET /api/purchase-orders — List Purchase Orders ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const { status, supplierId, outletId, search, limit, offset } = request.query as {
      status?: string;
      supplierId?: string;
      outletId?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };

    const where: Prisma.PurchaseOrderWhereInput = { tenantId: request.tenantId };

    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (supplierId) {
      where.supplierId = supplierId;
    }
    if (outletId) {
      where.outletId = outletId;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { poNumber: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { supplier: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const take = limit ? parseInt(limit, 10) : 50;
    const skip = offset ? parseInt(offset, 10) : 0;

    const [purchaseOrders, totalCount] = await Promise.all([
      fastify.prisma.purchaseOrder.findMany({
        where,
        include: {
          supplier: true,
          outlet: { select: { id: true, name: true, code: true } },
          items: {
            include: {
              product: {
                select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      fastify.prisma.purchaseOrder.count({ where }),
    ]);

    return { purchaseOrders, totalCount };
  });

  // ── POST /api/purchase-orders — Create Purchase Order ──
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const data = createPOSchema.parse(request.body);

    const poNumber = data.poNumber?.trim() || `PO-${Date.now().toString().slice(-6)}`;
    const subtotal = data.items.reduce((sum, item) => sum + item.quantityOrdered * item.unitCost, 0);
    const tax = data.tax || 0;
    const total = subtotal + tax;

    const orderDate = data.orderDate ? new Date(data.orderDate) : new Date();
    const expectedDate = data.expectedDate ? new Date(data.expectedDate) : null;

    const purchaseOrder = await fastify.prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: request.tenantId,
          supplierId: data.supplierId || null,
          outletId: data.outletId || null,
          poNumber,
          orderDate,
          expectedDate,
          status: 'ORDERED',
          subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
          tax: new Prisma.Decimal(tax.toFixed(2)),
          total: new Prisma.Decimal(total.toFixed(2)),
          notes: data.notes || null,
        },
      });

      await tx.purchaseOrderItem.createMany({
        data: data.items.map((item) => ({
          purchaseOrderId: po.id,
          productId: item.productId,
          variantId: item.variantId || null,
          quantityOrdered: new Prisma.Decimal(item.quantityOrdered),
          quantityReceived: new Prisma.Decimal(0),
          unitCost: new Prisma.Decimal(item.unitCost.toFixed(2)),
          lineTotal: new Prisma.Decimal((item.quantityOrdered * item.unitCost).toFixed(2)),
        })),
      });

      return tx.purchaseOrder.findUnique({
        where: { id: po.id },
        include: {
          supplier: true,
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true } },
            },
          },
        },
      });
    });

    return reply.status(201).send(purchaseOrder);
  });

  // ── GET /api/purchase-orders/:id — Get Purchase Order Details ──
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const purchaseOrder = await fastify.prisma.purchaseOrder.findFirst({
      where: { id, tenantId: request.tenantId },
      include: {
        supplier: true,
        outlet: { select: { id: true, name: true, code: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true } },
          },
        },
      },
    });

    if (!purchaseOrder) {
      return reply.status(404).send({ error: 'Purchase Order not found' });
    }

    return purchaseOrder;
  });

  // ── PUT /api/purchase-orders/:id — Update Purchase Order ──
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const data = updatePOSchema.parse(request.body);

    const existing = await fastify.prisma.purchaseOrder.findFirst({
      where: { id, tenantId: request.tenantId },
      include: { items: true },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Purchase Order not found' });
    }

    if (existing.status === 'RECEIVED') {
      return reply.status(400).send({ error: 'Cannot modify a received Purchase Order' });
    }

    const updated = await fastify.prisma.$transaction(async (tx) => {
      let subtotal = existing.subtotal ? Number(existing.subtotal) : 0;
      let tax = data.tax !== undefined ? data.tax : (existing.tax ? Number(existing.tax) : 0);

      if (data.items) {
        await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
        subtotal = data.items.reduce((sum, item) => sum + item.quantityOrdered * item.unitCost, 0);

        await tx.purchaseOrderItem.createMany({
          data: data.items.map((item) => ({
            purchaseOrderId: id,
            productId: item.productId,
            variantId: item.variantId || null,
            quantityOrdered: new Prisma.Decimal(item.quantityOrdered),
            quantityReceived: new Prisma.Decimal(0),
            unitCost: new Prisma.Decimal(item.unitCost.toFixed(2)),
            lineTotal: new Prisma.Decimal((item.quantityOrdered * item.unitCost).toFixed(2)),
          })),
        });
      }

      const total = subtotal + tax;

      return tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId: data.supplierId !== undefined ? data.supplierId : existing.supplierId,
          outletId: data.outletId !== undefined ? data.outletId : existing.outletId,
          expectedDate: data.expectedDate ? new Date(data.expectedDate) : existing.expectedDate,
          status: data.status || existing.status,
          notes: data.notes !== undefined ? data.notes : existing.notes,
          subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
          tax: new Prisma.Decimal(tax.toFixed(2)),
          total: new Prisma.Decimal(total.toFixed(2)),
        },
        include: {
          supplier: true,
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true } },
            },
          },
        },
      });
    });

    return updated;
  });

  // ── POST /api/purchase-orders/:id/receive — Stock Inward Intake & Auto Expense ──
  fastify.post('/:id/receive', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const po = await fastify.prisma.purchaseOrder.findFirst({
      where: { id, tenantId: request.tenantId },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    if (!po) {
      return reply.status(404).send({ error: 'Purchase Order not found' });
    }

    if (po.status === 'RECEIVED') {
      return reply.status(400).send({ error: 'Purchase Order has already been received' });
    }

    const result = await fastify.prisma.$transaction(async (tx) => {
      // 1. Increment product & variant stock levels
      for (const item of po.items) {
        const product = item.product;
        const addQty = Number(item.quantityOrdered);

        if (product.trackStock) {
          const currentStock = product.stock ? Number(product.stock) : 0;
          const updatedStock = currentStock + addQty;

          // If item has variantId, update variant stock in JSON array
          let updatedVariants = product.variants;
          if (item.variantId && Array.isArray(product.variants)) {
            updatedVariants = (product.variants as any[]).map((v: any) => {
              if (v.id === item.variantId) {
                const varCurrent = v.stock != null ? Number(v.stock) : 0;
                return { ...v, stock: varCurrent + addQty };
              }
              return v;
            });
          }

          await tx.product.update({
            where: { id: product.id },
            data: {
              stock: new Prisma.Decimal(updatedStock),
              variants: updatedVariants || Prisma.DbNull,
            },
          });
        }

        // Update item quantityReceived
        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { quantityReceived: item.quantityOrdered },
        });
      }

      // 2. Automatically generate linked Expense for P&L reporting
      const expenseTitle = `Purchase Order #${po.poNumber} — ${po.supplier?.name || 'Inventory Intake'}`;
      const expenseAmount = Number(po.total) || 0;

      const expense = await tx.expense.create({
        data: {
          tenantId: request.tenantId,
          outletId: po.outletId || null,
          userId: request.user?.id || null,
          title: expenseTitle,
          category: 'INGREDIENTS', // Counted as cost of goods
          amount: new Prisma.Decimal(expenseAmount.toFixed(2)),
          paymentMethod: 'BANK_TRANSFER',
          reference: po.poNumber,
          notes: po.notes || 'Inward stock intake from Purchase Order',
          date: new Date(),
        },
      });

      // 3. Mark PO as RECEIVED and link expenseId
      const updatedPO = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'RECEIVED',
          receivedDate: new Date(),
          expenseId: expense.id,
        },
        include: {
          supplier: true,
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true, unit: true, trackStock: true, stock: true } },
            },
          },
        },
      });

      return { purchaseOrder: updatedPO, expense };
    });

    return result;
  });

  // ── DELETE /api/purchase-orders/:id — Delete PO ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const po = await fastify.prisma.purchaseOrder.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!po) {
      return reply.status(404).send({ error: 'Purchase Order not found' });
    }

    if (po.status === 'RECEIVED') {
      return reply.status(400).send({ error: 'Cannot delete a received Purchase Order' });
    }

    await fastify.prisma.purchaseOrder.delete({ where: { id } });
    return { success: true, message: 'Purchase Order deleted' };
  });
}
