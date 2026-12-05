// BoliFlow API — Billing (Swipe) routes
// Checkout, status reconciliation, webhooks and SUPER_ADMIN Swipe settings.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { getEnv } from '../../config/env';
import { getPlan } from '../../config/plans';
import { getLandingContent } from '../../services/landing-content';
import {
  getSwipeConfig,
  toSettingsView,
  assertSwipeConfigured,
} from '../../services/swipe/config';
import { clearSwipeTokenCache } from '../../services/swipe/token';
import {
  createSwipePayment,
  getSwipePayment,
  testSwipeConnection,
  SwipeApiError,
} from '../../services/swipe/client';
import { verifySwipeWebhook } from '../../services/swipe/webhooks';
import {
  amountForPeriod,
  periodLabel,
  assertPlanFits,
  fulfilPaidOrder,
  findOrderBySwipeIds,
} from '../../services/billing';

const planSchema = z.enum(['STANDARD', 'PRO', 'ENTERPRISE']);
const periodSchema = z.enum(['MONTH', 'YEAR']);

const checkoutSchema = z.object({
  plan: planSchema,
  period: periodSchema.default('MONTH'),
});

const ORDER_TTL_MS = 15 * 60 * 1000;
const lastSyncAt = new Map<string, number>();

function orderDto(order: any) {
  return {
    id: order.id,
    status: order.status,
    plan: order.plan,
    period: order.period,
    amount: order.amount,
    currency: order.currency,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    qrDataUrl: order.qrPngBase64 ? `data:image/png;base64,${order.qrPngBase64}` : null,
    paymentUrl: order.paymentUrl || null,
    reference: order.swipeReference || null,
  };
}

function canManageBilling(role: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'OWNER' || role === 'MANAGER';
}

async function syncPendingOrder(fastify: FastifyInstance, order: any): Promise<void> {
  if (!order || order.status !== 'PENDING' || !order.swipePaymentId) return;

  const now = Date.now();
  const last = lastSyncAt.get(order.id) || 0;
  if (now - last < 1500) return;
  lastSyncAt.set(order.id, now);

  try {
    const config = await getSwipeConfig(fastify.prisma);
    if (!config.enabled) return;

    const payment = await getSwipePayment(config, order.swipePaymentId);

    if (payment.status === 'COMPLETED') {
      const amountMatches = Math.abs(Number(payment.amount) - Number(order.amount)) <= 0.01;
      const currencyMatches = String(payment.currency).toUpperCase() === String(order.currency).toUpperCase();
      if (!amountMatches || !currencyMatches) {
        fastify.log.error({ orderId: order.id, payment, order }, '[Billing] Swipe payment mismatch');
        return;
      }
      await fulfilPaidOrder(fastify.prisma, order.id, payment.id, payment);
      lastSyncAt.delete(order.id);
      return;
    }

    if (payment.status === 'EXPIRED' || payment.status === 'CANCELLED') {
      await fastify.prisma.billingOrder.updateMany({
        where: { id: order.id, status: 'PENDING' },
        data: { status: payment.status, raw: payment as any },
      });
      lastSyncAt.delete(order.id);
    }
  } catch (err: any) {
    fastify.log.warn({ orderId: order.id, error: err.message }, '[Billing] Status reconciliation failed');
  }
}

export async function billingRoutes(fastify: FastifyInstance): Promise<void> {
  // GET /api/billing/config — what the paywall/upgrade UI needs
  fastify.get('/config', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const tenantId = request.tenantId;
    const [swipeConfig, landing, subscription] = await Promise.all([
      getSwipeConfig(fastify.prisma),
      getLandingContent(fastify.prisma),
      fastify.prisma.subscription.findUnique({ where: { tenantId } }),
    ]);

    const plans = Object.fromEntries(
      (['STANDARD', 'PRO', 'ENTERPRISE'] as const).map((key) => {
        const price = landing.plans[key].price;
        return [key, {
          label: getPlan(key).label,
          price,
          yearlyPrice: amountForPeriod(price, 'YEAR'),
          tagline: landing.plans[key].tagline,
          features: landing.plans[key].features,
        }];
      })
    );

    return {
      enabled: swipeConfig.enabled,
      currency: swipeConfig.currency,
      paymentType: swipeConfig.paymentType,
      plans,
      subscription: subscription
        ? {
            plan: subscription.plan,
            status: subscription.status,
            trialEndsAt: subscription.trialEndsAt,
            periodEndsAt: subscription.periodEndsAt,
          }
        : null,
    };
  });

  // POST /api/billing/checkout — create or reuse a Swipe payment request
  fastify.post('/checkout', {
    preHandler: [fastify.authenticate],
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!canManageBilling(request.user.role)) {
      return reply.status(403).send({ error: 'Only owners and managers can manage billing' });
    }

    const body = checkoutSchema.parse(request.body);
    const tenantId = request.tenantId;

    const config = await getSwipeConfig(fastify.prisma);
    if (!config.enabled) {
      return reply.status(503).send({ error: 'Swipe payments are not configured' });
    }
    assertSwipeConfigured(config);

    const fit = await assertPlanFits(fastify.prisma, tenantId, body.plan);
    if (!fit.ok) {
      return reply.status(409).send({ error: 'Plan limit exceeded', code: fit.code, message: fit.message });
    }

    const landing = await getLandingContent(fastify.prisma);
    const monthlyPrice = landing.plans[body.plan].price;
    const amount = amountForPeriod(monthlyPrice, body.period);
    if (!Number.isFinite(amount) || amount <= 0) {
      return reply.status(400).send({ error: 'This plan does not have a payable price yet' });
    }

    // Reuse an existing open request so reloads do not spray live QR codes.
    const open = await fastify.prisma.billingOrder.findFirst({
      where: {
        tenantId,
        plan: body.plan,
        period: body.period,
        status: 'PENDING',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (open) {
      return reply.send(orderDto(open));
    }

    const description = `${getPlan(body.plan).label} — ${periodLabel(body.period)}`;
    try {
      const payment = await createSwipePayment(config, {
        amount,
        currency: config.currency,
        type: config.paymentType,
        description,
      });

      const order = await fastify.prisma.billingOrder.create({
        data: {
          tenantId,
          plan: body.plan,
          period: body.period,
          amount,
          currency: config.currency,
          status: 'PENDING',
          swipePaymentId: payment.id,
          swipeReference: payment.reference,
          swipeShortCode: payment.short_code || payment.reference,
          qrPngBase64: payment.qr_data || null,
          paymentUrl: payment.payment_url || null,
          description,
          expiresAt: new Date(Date.now() + ORDER_TTL_MS),
          raw: payment as any,
        },
      });

      return reply.status(201).send(orderDto(order));
    } catch (err: any) {
      fastify.log.error({ err }, '[Billing] Swipe create payment failed');
      const status = err instanceof SwipeApiError && err.status >= 400 && err.status < 500 ? 400 : 502;
      return reply.status(status).send({
        error: 'Unable to start Swipe checkout',
        message: err?.detail || err?.message || 'Swipe request failed',
      });
    }
  });

  // GET /api/billing/orders/:id — polling + reconciliation
  fastify.get('/orders/:id', {
    preHandler: [fastify.authenticate],
    config: { rateLimit: { max: 180, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    let order = await fastify.prisma.billingOrder.findFirst({
      where: { id, tenantId: request.tenantId },
    });
    if (!order) return reply.status(404).send({ error: 'Order not found' });

    if (order.status === 'PENDING') {
      await syncPendingOrder(fastify, order);
      order = await fastify.prisma.billingOrder.findFirst({
        where: { id, tenantId: request.tenantId },
      });
    }

    return orderDto(order);
  });

  // POST /api/billing/webhooks/swipe — signature-verified, idempotent
  fastify.post('/webhooks/swipe', {
    config: { rateLimit: { max: 300, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const rawBody = (request as any).rawBody;
    if (!rawBody) {
      return reply.status(400).send({ error: 'Raw body unavailable' });
    }

    const config = await getSwipeConfig(fastify.prisma);
    if (!config.webhookSecret) {
      return reply.status(503).send({ error: 'Swipe webhook secret is not configured' });
    }

    const headers = {
      id: request.headers['webhook-id'] as string | undefined,
      timestamp: request.headers['webhook-timestamp'] as string | undefined,
      signature: request.headers['webhook-signature'] as string | undefined,
    };

    const valid = verifySwipeWebhook(
      rawBody.toString('utf8'),
      { id: headers.id || null, timestamp: headers.timestamp || null, signature: headers.signature || null },
      config.webhookSecret
    );
    if (!valid) {
      fastify.log.warn('[Billing] Invalid Swipe webhook signature');
      return reply.status(400).send({ error: 'Invalid signature' });
    }

    let event: any;
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return reply.status(400).send({ error: 'Invalid JSON' });
    }

    const webhookId = headers.id as string;
    try {
      await fastify.prisma.swipeWebhookEvent.create({
        data: { webhookId, eventType: event?.eventType || null, payload: event as any },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return reply.status(204).send();
      }
      throw err;
    }

    const data = event?.data || {};
    const order = await findOrderBySwipeIds(
      fastify.prisma,
      data.transaction_id || null,
      data.transaction_code || null
    );

    if (!order) {
      fastify.log.warn({ data }, '[Billing] Swipe webhook for unknown order');
      return reply.status(204).send();
    }

    if (data.status === 'COMPLETED') {
      const amountMatches = Math.abs(Number(data.amount) - Number(order.amount)) <= 0.01;
      const currencyMatches = String(data.currency || '').toUpperCase() === String(order.currency).toUpperCase();
      if (!amountMatches || !currencyMatches) {
        fastify.log.error({ orderId: order.id, data }, '[Billing] Swipe webhook amount/currency mismatch');
        return reply.status(204).send();
      }
      await fulfilPaidOrder(fastify.prisma, order.id, data.transaction_id || null, event);
    } else if (data.status === 'EXPIRED' || data.status === 'CANCELLED') {
      await fastify.prisma.billingOrder.updateMany({
        where: { id: order.id, status: 'PENDING' },
        data: { status: data.status, raw: event as any },
      });
    }

    return reply.status(204).send();
  });
}

const swipeSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  environment: z.enum(['development', 'production', 'mock']).optional(),
  baseUrl: z.string().url().or(z.literal('')).optional(),
  clientId: z.string().max(300).optional(),
  clientSecret: z.string().max(1000).optional(),
  webhookSecret: z.string().max(1000).optional(),
  currency: z.enum(['MVR', 'USD']).optional(),
  paymentType: z.enum(['QR', 'LINK']).optional(),
});

export async function billingAdminRoutes(fastify: FastifyInstance): Promise<void> {
  const guard = [fastify.authenticate, fastify.requirePermission('manage_tenants')];
  const env = getEnv();

  fastify.get('/', { preHandler: guard }, async () => {
    const config = await getSwipeConfig(fastify.prisma);
    return toSettingsView(config, env.FRONTEND_URL);
  });

  fastify.put('/', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = swipeSettingsSchema.parse(request.body);
    const existing = await fastify.prisma.swipeSettings.findUnique({ where: { id: 'default' } });

    const clientId = body.clientId !== undefined ? body.clientId.trim() : existing?.clientId || '';
    const clientSecret = body.clientSecret?.trim() || existing?.clientSecret || '';
    const webhookSecret = body.webhookSecret?.trim() || existing?.webhookSecret || '';
    const enabled = body.enabled ?? existing?.enabled ?? false;

    if (enabled && (!clientId || !clientSecret || !webhookSecret)) {
      return reply.status(400).send({
        error: 'Swipe is enabled but incomplete',
        message: 'Client ID, client secret and webhook secret are required to enable payments.',
      });
    }

    await fastify.prisma.swipeSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        enabled,
        environment: body.environment || 'development',
        baseUrl: body.baseUrl || null,
        clientId: clientId || null,
        clientSecret: clientSecret || null,
        webhookSecret: webhookSecret || null,
        currency: body.currency || 'MVR',
        paymentType: body.paymentType || 'QR',
        updatedBy: request.user.id,
      },
      update: {
        enabled,
        environment: body.environment ?? existing?.environment ?? 'development',
        baseUrl: body.baseUrl ?? existing?.baseUrl ?? null,
        clientId: clientId || null,
        // Blank secret fields keep the stored value.
        clientSecret: clientSecret || null,
        webhookSecret: webhookSecret || null,
        currency: body.currency ?? existing?.currency ?? 'MVR',
        paymentType: body.paymentType ?? existing?.paymentType ?? 'QR',
        updatedBy: request.user.id,
      },
    });

    clearSwipeTokenCache();
    const config = await getSwipeConfig(fastify.prisma);
    return toSettingsView(config, env.FRONTEND_URL);
  });

  fastify.post('/test', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const config = await getSwipeConfig(fastify.prisma);
    if (!config.enabled || !config.clientId || !config.clientSecret) {
      return reply.status(400).send({ error: 'Save valid Swipe credentials before testing' });
    }
    try {
      const whoami = await testSwipeConnection(config);
      return { ok: true, ...whoami };
    } catch (err: any) {
      return reply.status(400).send({
        error: 'Swipe connection failed',
        message: err?.detail || err?.message || 'Unknown error',
      });
    }
  });
}
