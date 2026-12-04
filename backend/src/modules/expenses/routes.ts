// BoliFlow API — Expense Management Routes
// Records and tracks operational expenses, categorized costs, and payment methods.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createExpenseSchema = z.object({
  title: z.string().min(1, 'Title is required').max(150),
  category: z.string().min(1, 'Category is required'),
  amount: z.number().positive('Amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'CARD', 'QR_PAY', 'BANK_TRANSFER', 'ACCOUNT', 'OTHER']).default('CASH'),
  reference: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
  receiptUrl: z.string().optional(),
  date: z.string().optional(),
  outletId: z.string().optional(),
});

const updateExpenseSchema = z.object({
  title: z.string().min(1).max(150).optional(),
  category: z.string().min(1).optional(),
  amount: z.number().positive().optional(),
  paymentMethod: z.enum(['CASH', 'CARD', 'QR_PAY', 'BANK_TRANSFER', 'ACCOUNT', 'OTHER']).optional(),
  reference: z.string().max(100).optional(),
  notes: z.string().max(500).optional(),
  receiptUrl: z.string().optional(),
  date: z.string().optional(),
  outletId: z.string().optional(),
});

export async function expenseRoutes(fastify: FastifyInstance) {
  // ── GET /api/expenses — List expenses with filters ──
  fastify.get('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_expenses')],
  }, async (request: FastifyRequest) => {
    const { from, to, category, outletId, search, limit, offset } = request.query as {
      from?: string;
      to?: string;
      category?: string;
      outletId?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };

    const where: any = { tenantId: request.tenantId };

    if (category && category !== 'ALL') {
      where.category = { equals: category, mode: 'insensitive' };
    }

    if (outletId) {
      where.outletId = outletId;
    }

    if (from || to) {
      where.date = {};
      if (from) {
        const startDate = new Date(from);
        if (from.length <= 10) startDate.setHours(0, 0, 0, 0);
        where.date.gte = startDate;
      }
      if (to) {
        const endDate = new Date(to);
        if (to.length <= 10) endDate.setHours(23, 59, 59, 999);
        where.date.lte = endDate;
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { reference: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
      ];
    }

    const take = limit ? Math.min(parseInt(limit, 10), 200) : 100;
    const skip = offset ? parseInt(offset, 10) : 0;

    const [expenses, totalCount] = await Promise.all([
      fastify.prisma.expense.findMany({
        where,
        include: {
          outlet: { select: { id: true, name: true, code: true } },
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { date: 'desc' },
        take,
        skip,
      }),
      fastify.prisma.expense.count({ where }),
    ]);

    return { expenses, totalCount };
  });

  // ── GET /api/expenses/summary — Expense analytics by category & payment method ──
  fastify.get('/summary', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_expenses')],
  }, async (request: FastifyRequest) => {
    const { from, to, outletId } = request.query as {
      from?: string;
      to?: string;
      outletId?: string;
    };

    const where: any = { tenantId: request.tenantId };

    if (outletId) where.outletId = outletId;

    if (from || to) {
      where.date = {};
      if (from) {
        const startDate = new Date(from);
        if (from.length <= 10) startDate.setHours(0, 0, 0, 0);
        where.date.gte = startDate;
      }
      if (to) {
        const endDate = new Date(to);
        if (to.length <= 10) endDate.setHours(23, 59, 59, 999);
        where.date.lte = endDate;
      }
    }

    const expenses = await fastify.prisma.expense.findMany({
      where,
      select: {
        id: true,
        amount: true,
        category: true,
        paymentMethod: true,
        date: true,
      },
    });

    let totalAmount = 0;
    const categoryMap: Record<string, { category: string; amount: number; count: number }> = {};
    const paymentMap: Record<string, { method: string; amount: number; count: number }> = {};

    expenses.forEach(e => {
      const amt = Number(e.amount || 0);
      totalAmount += amt;

      const cat = e.category || 'OTHER';
      if (!categoryMap[cat]) categoryMap[cat] = { category: cat, amount: 0, count: 0 };
      categoryMap[cat].amount += amt;
      categoryMap[cat].count += 1;

      const method = e.paymentMethod || 'CASH';
      if (!paymentMap[method]) paymentMap[method] = { method, amount: 0, count: 0 };
      paymentMap[method].amount += amt;
      paymentMap[method].count += 1;
    });

    return {
      totalAmount: Math.round(totalAmount * 100) / 100,
      count: expenses.length,
      byCategory: Object.values(categoryMap).sort((a, b) => b.amount - a.amount),
      byPaymentMethod: Object.values(paymentMap).sort((a, b) => b.amount - a.amount),
    };
  });

  // ── POST /api/expenses — Create a new expense ──
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_expenses')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createExpenseSchema.parse(request.body);

    const expense = await fastify.prisma.expense.create({
      data: {
        tenantId: request.tenantId,
        outletId: body.outletId || null,
        userId: request.user.id || null,
        title: body.title.trim(),
        category: body.category.toUpperCase().trim(),
        amount: body.amount,
        paymentMethod: body.paymentMethod,
        reference: body.reference?.trim() || null,
        notes: body.notes?.trim() || null,
        receiptUrl: body.receiptUrl || null,
        date: body.date ? new Date(body.date) : new Date(),
      },
      include: {
        outlet: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return reply.status(201).send(expense);
  });

  // ── PUT /api/expenses/:id — Update an expense ──
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_expenses')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateExpenseSchema.parse(request.body);

    const existing = await fastify.prisma.expense.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Expense not found' });
    }

    const updated = await fastify.prisma.expense.update({
      where: { id },
      data: {
        title: body.title !== undefined ? body.title.trim() : undefined,
        category: body.category !== undefined ? body.category.toUpperCase().trim() : undefined,
        amount: body.amount !== undefined ? body.amount : undefined,
        paymentMethod: body.paymentMethod,
        reference: body.reference !== undefined ? (body.reference.trim() || null) : undefined,
        notes: body.notes !== undefined ? (body.notes.trim() || null) : undefined,
        receiptUrl: body.receiptUrl !== undefined ? (body.receiptUrl || null) : undefined,
        date: body.date ? new Date(body.date) : undefined,
        outletId: body.outletId !== undefined ? (body.outletId || null) : undefined,
      },
      include: {
        outlet: { select: { id: true, name: true, code: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return updated;
  });

  // ── DELETE /api/expenses/:id — Delete an expense ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_expenses')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const existing = await fastify.prisma.expense.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!existing) {
      return reply.status(404).send({ error: 'Expense not found' });
    }

    await fastify.prisma.expense.delete({ where: { id } });

    return { success: true, message: 'Expense deleted' };
  });
}
