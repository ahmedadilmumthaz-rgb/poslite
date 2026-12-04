// BoliFlow API — Customers Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createCustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.string().optional(),
  creditLimit: z.coerce.number().nonnegative().optional(),
  loyaltyPts: z.coerce.number().int().nonnegative().optional(),
  lifetimePoints: z.coerce.number().int().nonnegative().optional(),
  loyaltyTier: z.string().optional(),
});

const updateCustomerSchema = createCustomerSchema.partial();

const customerPaymentSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  method: z.string().min(1),
  reference: z.string().optional(),
  notes: z.string().optional(),
  date: z.string().optional(),
});

// Normalize client payment method ids (cash/card/qr/bankTransfer/account) to enum values
export function normalizePaymentMethod(m: string): string {
  const cleaned = String(m || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleaned === 'CASH') return 'CASH';
  if (cleaned === 'CARD') return 'CARD';
  if (cleaned === 'QR' || cleaned === 'QRPAY') return 'QR_PAY';
  if (cleaned === 'BANKTRANSFER' || cleaned === 'TRANSFER' || cleaned === 'BANK') return 'BANK_TRANSFER';
  if (cleaned === 'ACCOUNT' || cleaned === 'CUSTOMERACCOUNT' || cleaned === 'CREDIT') return 'ACCOUNT';
  return 'OTHER';
}

export async function customerRoutes(fastify: FastifyInstance) {
  // GET /api/customers
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const customers = await fastify.prisma.customer.findMany({
      where: { tenantId: request.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return customers;
  });

  // GET /api/customers/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const customer = await fastify.prisma.customer.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!customer) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return customer;
  });

  // POST /api/customers
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createCustomerSchema.parse(request.body);

    const customer = await fastify.prisma.customer.create({
      data: {
        tenantId: request.tenantId,
        ...body,
      },
    });

    return reply.status(201).send(customer);
  });

  // PUT /api/customers/:id
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateCustomerSchema.parse(request.body);

    const customer = await fastify.prisma.customer.updateMany({
      where: { id, tenantId: request.tenantId },
      data: body,
    });

    if (customer.count === 0) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return await fastify.prisma.customer.findUnique({ where: { id } });
  });

  // DELETE /api/customers/:id
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const customer = await fastify.prisma.customer.deleteMany({
      where: { id, tenantId: request.tenantId },
    });

    if (customer.count === 0) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return { success: true };
  });

  // POST /api/customers/:id/payments — record a customer pay-down (reduces balance)
  fastify.post('/:id/payments', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = customerPaymentSchema.parse(request.body);

    const customer = await fastify.prisma.customer.findFirst({
      where: { id, tenantId: request.tenantId },
    });
    if (!customer) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    // Stored as a negative amount: balance = SUM(payments.amount) over customerId
    // (positive = charge owed, negative = payment received).
    const payment = await fastify.prisma.payment.create({
      data: {
        customerId: customer.id,
        method: normalizePaymentMethod(body.method) as any,
        amount: -Math.round(Number(body.amount) * 100) / 100,
        reference: body.reference || null,
        notes: body.notes || null,
        paidAt: body.date ? new Date(body.date) : new Date(),
      },
    });

    return reply.status(201).send(payment);
  });

  // GET /api/customers/:id/payments — ledger + computed balance
  fastify.get('/:id/payments', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const customer = await fastify.prisma.customer.findFirst({
      where: { id, tenantId: request.tenantId },
    });
    if (!customer) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    const payments = await fastify.prisma.payment.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: 'asc' },
    });

    const balance = payments.reduce((sum, p) => sum + Number(p.amount), 0);

    return {
      customerId: customer.id,
      name: customer.name,
      creditLimit: customer.creditLimit !== null ? Number(customer.creditLimit) : null,
      balance: Math.round(balance * 100) / 100,
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
      })),
    };
  });
}
