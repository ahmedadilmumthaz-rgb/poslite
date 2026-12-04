// BoliFlow API — Reports Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Decimal } from '@prisma/client/runtime/library';
import { emailService } from '../../services/email';

function parseDateFilter(from?: string, to?: string, date?: string, all?: string) {
  if (all === 'true' || all === '1' || date === 'all') return undefined;
  if (from || to) {
    const filter: any = {};
    if (from) {
      const start = new Date(from);
      if (from.length <= 10) start.setHours(0, 0, 0, 0);
      filter.gte = start;
    }
    if (to) {
      const end = new Date(to);
      if (to.length <= 10) end.setHours(23, 59, 59, 999);
      filter.lte = end;
    }
    return filter;
  }
  if (date) {
    const targetDate = new Date(date);
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);
    return { gte: startOfDay, lte: endOfDay };
  }
  // Default to today if nothing passed
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  return { gte: startOfDay, lte: endOfDay };
}

export async function reportRoutes(fastify: FastifyInstance) {
  // ── GET /api/reports/financial-summary — Comprehensive sales, tax, service charge, expenses & profit ──
  fastify.get('/financial-summary', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { from, to, date, all, outletId } = request.query as {
      from?: string;
      to?: string;
      date?: string;
      all?: string;
      outletId?: string;
    };

    const dateFilter = parseDateFilter(from, to, date, all);

    const orderWhere: any = {
      tenantId: request.tenantId,
      status: { not: 'CANCELLED' },
    };
    if (outletId) orderWhere.outletId = outletId;
    if (dateFilter) orderWhere.createdAt = dateFilter;

    const expenseWhere: any = {
      tenantId: request.tenantId,
    };
    if (outletId) expenseWhere.outletId = outletId;
    if (dateFilter) expenseWhere.date = dateFilter;

    const [orders, expenses] = await Promise.all([
      fastify.prisma.order.findMany({
        where: orderWhere,
        include: { payments: true },
        orderBy: { createdAt: 'desc' },
      }),
      fastify.prisma.expense.findMany({
        where: expenseWhere,
        orderBy: { date: 'desc' },
      }),
    ]);

    let grossSales = 0;
    let totalDiscount = 0;
    let netSales = 0;
    let taxCollected = 0;
    let serviceChargeCollected = 0;
    let totalRevenue = 0;

    const paymentMap: Record<string, { method: string; amount: number; count: number }> = {};
    const orderTypeMap: Record<string, { orderType: string; revenue: number; count: number }> = {
      TAKEOUT: { orderType: 'TAKEOUT', revenue: 0, count: 0 },
      DINE_IN: { orderType: 'DINE_IN', revenue: 0, count: 0 },
      DELIVERY: { orderType: 'DELIVERY', revenue: 0, count: 0 },
    };

    orders.forEach(o => {
      const sub = Number(o.subtotal || 0);
      const disc = Number(o.discount || 0);
      const tx = Number(o.tax || 0);
      const sc = Number(o.serviceCharge || 0);
      const tot = Number(o.total || 0);

      grossSales += sub;
      totalDiscount += disc;
      netSales += Math.max(0, sub - disc);
      taxCollected += tx;
      serviceChargeCollected += sc;
      totalRevenue += tot;

      const ot = o.orderType || 'TAKEOUT';
      if (!orderTypeMap[ot]) orderTypeMap[ot] = { orderType: ot, revenue: 0, count: 0 };
      orderTypeMap[ot].revenue += tot;
      orderTypeMap[ot].count += 1;

      (o.payments || []).forEach(p => {
        const m = p.method || 'CASH';
        const a = Number(p.amount || 0);
        if (!paymentMap[m]) paymentMap[m] = { method: m, amount: 0, count: 0 };
        paymentMap[m].amount += a;
        paymentMap[m].count += 1;
      });
    });

    let totalExpenses = 0;
    const expenseCategoryMap: Record<string, { category: string; amount: number; count: number }> = {};
    const expensePaymentMap: Record<string, { method: string; amount: number; count: number }> = {};

    expenses.forEach(e => {
      const amt = Number(e.amount || 0);
      totalExpenses += amt;

      const cat = e.category || 'OTHER';
      if (!expenseCategoryMap[cat]) expenseCategoryMap[cat] = { category: cat, amount: 0, count: 0 };
      expenseCategoryMap[cat].amount += amt;
      expenseCategoryMap[cat].count += 1;

      const pm = e.paymentMethod || 'CASH';
      if (!expensePaymentMap[pm]) expensePaymentMap[pm] = { method: pm, amount: 0, count: 0 };
      expensePaymentMap[pm].amount += amt;
      expensePaymentMap[pm].count += 1;
    });

    const operatingProfit = (netSales + serviceChargeCollected) - totalExpenses;
    const netProfit = operatingProfit;
    const profitMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

    return {
      period: { from: from || null, to: to || null, date: date || null },
      sales: {
        orderCount: orders.length,
        grossSales: Math.round(grossSales * 100) / 100,
        totalDiscount: Math.round(totalDiscount * 100) / 100,
        netSales: Math.round(netSales * 100) / 100,
        taxCollected: Math.round(taxCollected * 100) / 100,
        serviceChargeCollected: Math.round(serviceChargeCollected * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        avgTicket: orders.length > 0 ? Math.round((totalRevenue / orders.length) * 100) / 100 : 0,
      },
      profit: {
        grossProfit: Math.round(netSales * 100) / 100,
        operatingProfit: Math.round(operatingProfit * 100) / 100,
        netProfit: Math.round(netProfit * 100) / 100,
        profitMargin: Math.round(profitMargin * 10) / 10,
      },
      expenses: {
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        count: expenses.length,
        byCategory: Object.values(expenseCategoryMap).sort((a, b) => b.amount - a.amount),
        byPaymentMethod: Object.values(expensePaymentMap).sort((a, b) => b.amount - a.amount),
      },
      paymentBreakdown: Object.values(paymentMap).sort((a, b) => b.amount - a.amount),
      revenueByType: Object.values(orderTypeMap),
    };
  });

  // GET /api/reports/daily-sales
  fastify.get('/daily-sales', {
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
  }, async (request: FastifyRequest) => {
    const { date, all, from, to } = request.query as { date?: string; all?: string; from?: string; to?: string };
    
    const where: any = {
      tenantId: request.tenantId,
      status: { not: 'CANCELLED' },
    };

    const dateFilter = parseDateFilter(from, to, date, all);
    if (dateFilter) where.createdAt = dateFilter;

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
      date: date || (from ? `${from} to ${to || ''}` : new Date().toISOString().split('T')[0]),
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
    const { limit, from, to } = request.query as { limit?: string; from?: string; to?: string };
    const topLimit = parseInt(limit || '10');

    const orderWhere: any = {
      tenantId: request.tenantId,
      status: { not: 'CANCELLED' },
    };
    const dateFilter = parseDateFilter(from, to);
    if (dateFilter) orderWhere.createdAt = dateFilter;

    const products = await fastify.prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        order: orderWhere,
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
    preHandler: [fastify.authenticate, fastify.requirePermission('view_reports')],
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
    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id: request.tenantId, deletedAt: null },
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

