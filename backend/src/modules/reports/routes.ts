// BoliFlow API — Reports Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Decimal } from '@prisma/client/runtime/library';

export async function reportRoutes(fastify: FastifyInstance) {
  // GET /api/reports/daily-sales
  fastify.get('/daily-sales', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { date } = request.query as { date?: string };
    const targetDate = date ? new Date(date) : new Date();
    
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const orders = await fastify.prisma.order.findMany({
      where: {
        tenantId: request.tenantId,
        createdAt: { gte: startOfDay, lte: endOfDay },
        status: { not: 'CANCELLED' },
      },
      include: { payments: true },
    });

    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total), 0);
    const cashSales = orders
      .filter(o => o.payments.some(p => p.method === 'CASH'))
      .reduce((sum, o) => sum + Number(o.total), 0);
    const cardSales = orders
      .filter(o => o.payments.some(p => p.method === 'CARD'))
      .reduce((sum, o) => sum + Number(o.total), 0);
    const qrSales = orders
      .filter(o => o.payments.some(p => p.method === 'QR_PAY'))
      .reduce((sum, o) => sum + Number(o.total), 0);

    return {
      date: targetDate.toISOString().split('T')[0],
      totalRevenue,
      orderCount: orders.length,
      cashSales,
      cardSales,
      qrSales,
      avgTicket: orders.length > 0 ? totalRevenue / orders.length : 0,
    };
  });

  // GET /api/reports/top-products
  fastify.get('/top-products', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { limit } = request.query as { limit?: string };
    const topLimit = parseInt(limit || '10');

    const products = await fastify.prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        order: {
          tenantId: request.tenantId,
          status: { not: 'CANCELLED' },
        },
      },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: topLimit,
    });

    const productIds = products.map(p => p.productId);
    const productDetails = await fastify.prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    return products.map(p => ({
      product: productDetails.find(pd => pd.id === p.productId),
      totalQuantity: p._sum.quantity,
      totalRevenue: p._sum.total,
    }));
  });

  // GET /api/reports/revenue-by-type
  fastify.get('/revenue-by-type', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { from, to } = request.query as { from?: string; to?: string };

    const where: any = {
      tenantId: request.tenantId,
      status: { not: 'CANCELLED' },
    };

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const orders = await fastify.prisma.order.groupBy({
      by: ['orderType'],
      where,
      _sum: { total: true },
      _count: true,
    });

    return orders.map(o => ({
      orderType: o.orderType,
      revenue: o._sum.total,
      count: o._count,
    }));
  });

  // GET /api/reports/payment-breakdown
  fastify.get('/payment-breakdown', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { from, to } = request.query as { from?: string; to?: string };

    const where: any = {
      order: {
        tenantId: request.tenantId,
        status: { not: 'CANCELLED' },
      },
      status: 'COMPLETED',
    };

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const payments = await fastify.prisma.payment.groupBy({
      by: ['method'],
      where,
      _sum: { amount: true },
      _count: true,
    });

    return payments.map(p => ({
      method: p.method,
      total: p._sum.amount,
      count: p._count,
    }));
  });
}
