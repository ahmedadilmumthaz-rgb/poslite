// BoliFlow API — Reports Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Decimal } from '@prisma/client/runtime/library';
import { emailService } from '../../services/email';

export async function reportRoutes(fastify: FastifyInstance) {
  // GET /api/reports/daily-sales
  fastify.get('/daily-sales', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { date, all } = request.query as { date?: string; all?: string };
    
    const where: any = {
      tenantId: request.tenantId,
      status: { not: 'CANCELLED' },
    };

    if (!all && date !== 'all') {
      const targetDate = date ? new Date(date) : new Date();
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      where.createdAt = { gte: startOfDay, lte: endOfDay };
    }

    const orders = await fastify.prisma.order.findMany({
      where,
      include: { payments: true },
    });

    let totalRevenue = 0;
    let cashSales = 0;
    let cardSales = 0;
    let qrSales = 0;

    orders.forEach(o => {
      const orderTotal = Number(o.total || 0);
      totalRevenue += orderTotal;

      (o.payments || []).forEach(p => {
        const amt = Number(p.amount || 0);
        if (p.method === 'CASH') cashSales += amt;
        else if (p.method === 'CARD') cardSales += amt;
        else if (p.method === 'QR_PAY') qrSales += amt;
      });
    });

    return {
      date: date || new Date().toISOString().split('T')[0],
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      orderCount: orders.length,
      cashSales: Math.round(cashSales * 100) / 100,
      cardSales: Math.round(cardSales * 100) / 100,
      qrSales: Math.round(qrSales * 100) / 100,
      avgTicket: orders.length > 0 ? Math.round((totalRevenue / orders.length) * 100) / 100 : 0,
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
      totalQuantity: p._sum.quantity || 0,
      totalRevenue: Number(p._sum.total || 0),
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
      revenue: Number(o._sum.total || 0),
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
      total: Number(p._sum.amount || 0),
      count: p._count,
    }));
  });

  // POST /api/reports/send-z-report
  fastify.post('/send-z-report', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as any || {};

    // 1. Find tenant owner/manager email
    let recipientEmail = body.recipientEmail;
    let ownerName = 'Store Owner';

    if (!recipientEmail) {
      // Find tenant owner
      const ownerUser = await fastify.prisma.user.findFirst({
        where: {
          tenantId: request.tenantId,
          role: { in: ['OWNER', 'MANAGER', 'SUPER_ADMIN'] },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (ownerUser) {
        recipientEmail = ownerUser.email;
        ownerName = ownerUser.name || 'Store Owner';
      }
    }

    if (!recipientEmail && request.user?.email) {
      recipientEmail = request.user.email;
      ownerName = (request.user as any)?.name || request.user.email;
    }

    if (!recipientEmail) {
      return reply.status(400).send({ error: 'No recipient email found for tenant' });
    }

    // 2. Fetch Shop / Tenant Settings
    const tenant = await fastify.prisma.tenant.findUnique({
      where: { id: request.tenantId },
    });
    const shopName = body.shopName || tenant?.name || 'BoliFlow Cafe & Takeout';

    // 3. Ensure products sold breakdown exists
    let productsSold = body.productsSold;
    if (!productsSold || !Array.isArray(productsSold) || productsSold.length === 0) {
      const topItems = await fastify.prisma.orderItem.groupBy({
        by: ['productId'],
        where: {
          order: {
            tenantId: request.tenantId,
            status: { not: 'CANCELLED' },
          },
        },
        _sum: { quantity: true, total: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 15,
      });

      const productIds = topItems.map(i => i.productId);
      const products = await fastify.prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, name: true },
      });
      const productMap = new Map(products.map(p => [p.id, p.name]));

      productsSold = topItems.map(item => ({
        name: productMap.get(item.productId) || 'Menu Item',
        qty: item._sum.quantity || 0,
        revenue: Number(item._sum.total || 0),
      }));
    }

    // 4. Send Z-Report via Email Service (Mailgun)
    const reportData = {
      reportId: body.reportId || `Z-${Date.now().toString(36).toUpperCase()}`,
      timestamp: body.timestamp || new Date().toISOString(),
      shopName,
      counterName: body.counterName || 'Express Register 01',
      cashierName: body.cashierName || (request.user as any)?.name || request.user?.email,
      currencySymbol: body.currencySymbol || '$',
      totalRevenue: Number(body.totalRevenue || 0),
      totalGross: Number(body.totalGross || body.totalRevenue || 0),
      totalDiscount: Number(body.totalDiscount || 0),
      totalTax: Number(body.totalTax || 0),
      netSales: Number(body.netSales || body.totalRevenue || 0),
      orderCount: Number(body.orderCount || 0),
      cashExpected: Number(body.cashExpected || 0),
      cashCounted: Number(body.cashCounted || 0),
      variance: Number(body.variance || 0),
      paymentBreakdown: body.paymentBreakdown || [],
      productsSold,
      revenueByType: body.revenueByType || [],
      notes: body.notes || 'Register Closed',
    };

    const sendResult = await emailService.sendDailyZReport(recipientEmail, ownerName, reportData);

    return {
      success: sendResult.success,
      sentTo: recipientEmail,
      reportId: reportData.reportId,
      messageId: sendResult.messageId,
      error: sendResult.error,
    };
  });
}

