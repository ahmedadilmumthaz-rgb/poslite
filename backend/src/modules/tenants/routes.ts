// BoliFlow API — Tenants Module
// Platform-level tenant directory (SUPER_ADMIN only).

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Prisma, UserRole } from '@prisma/client';
import { z } from 'zod';
import { changeTenantStatus } from '../../services/tenant-lifecycle';
import { getPlan, getPlanLimits, trialEndsAt as computeTrialEndsAt } from '../../config/plans';
import { getLandingContent, LandingContent } from '../../services/landing-content';

const tenantStatusSchema = z.enum(['ACTIVE', 'TRIALING', 'SUSPENDED', 'CANCELLED', 'ARCHIVED']);
const planSchema = z.enum(['STANDARD', 'PRO', 'ENTERPRISE']);

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: tenantStatusSchema.optional(),
  plan: planSchema.optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(1).optional(),
  plan: planSchema.optional(),
  status: tenantStatusSchema.optional(),
  reason: z.string().max(500).optional(),
});

const archiveTenantSchema = z.object({
  reason: z.string().max(500).optional(),
});

const extendTrialSchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(7),
});

const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

const tenantDetailInclude = {
  _count: { select: { users: true, outlets: true, orders: true } },
  subscription: { select: { plan: true, status: true, trialEndsAt: true } },
  domains: { select: { domain: true }, orderBy: { createdAt: 'asc' as const }, take: 1 },
  users: {
    where: { role: { in: [UserRole.OWNER, UserRole.MANAGER] } },
    select: { email: true },
    orderBy: { createdAt: 'asc' as const },
    take: 1,
  },
} satisfies Prisma.TenantInclude;

type TenantRecord = Prisma.TenantGetPayload<{ include: typeof tenantDetailInclude }>;
type PriceMap = Record<string, number>;

function priceMap(landing: LandingContent): PriceMap {
  return {
    STANDARD: landing.plans.STANDARD.price,
    PRO: landing.plans.PRO.price,
    ENTERPRISE: landing.plans.ENTERPRISE.price,
  };
}

function toDto(t: TenantRecord, prices: PriceMap) {
  const subscriptionStatus = t.subscription?.status ?? null;
  const trialEndsAt = t.subscription?.trialEndsAt ?? null;
  const trialDaysLeft =
    subscriptionStatus === 'TRIAL' && trialEndsAt
      ? Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
      : null;

  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    status: t.status,
    plan: t.subscription?.plan || t.plan,
    mrr: prices[t.subscription?.plan || t.plan] ?? getPlan(t.plan).mrr,
    createdAt: t.createdAt,
    usersCount: t._count.users,
    outletsCount: t._count.outlets,
    ordersCount: t._count.orders,
    contactEmail: t.users[0]?.email ?? null,
    domains: t.domains,
    subscriptionStatus,
    trialEndsAt,
    trialDaysLeft,
  };
}

function buildWhere(query: z.infer<typeof listQuerySchema>): Prisma.TenantWhereInput {
  // Archived tenants have deletedAt set, so an explicit ARCHIVED filter must
  // not also require deletedAt: null.
  const where: Prisma.TenantWhereInput =
    query.status === 'ARCHIVED' ? { status: 'ARCHIVED' } : { deletedAt: null };

  if (query.status && query.status !== 'ARCHIVED') where.status = query.status;

  if (query.q) {
    where.OR = [
      { name: { contains: query.q, mode: 'insensitive' } },
      { slug: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  if (query.plan) {
    where.AND = [
      { OR: [{ plan: query.plan }, { subscription: { plan: query.plan } }] },
    ];
  }

  return where;
}

export async function tenantRoutes(fastify: FastifyInstance) {
  const guard = [fastify.authenticate, fastify.requirePermission('manage_tenants')];

  // GET /api/tenants/stats — platform metrics (registered before /:id)
  fastify.get('/stats', { preHandler: guard }, async () => {
    const base: Prisma.TenantWhereInput = { deletedAt: null };

    const [landing, total, grouped, archived, totalOutlets, subscriptions, withoutSubscription] =
      await Promise.all([
        getLandingContent(fastify.prisma),
        fastify.prisma.tenant.count({ where: base }),
        fastify.prisma.tenant.groupBy({
          by: ['status'],
          where: base,
          _count: { _all: true },
        }),
        fastify.prisma.tenant.count({ where: { status: 'ARCHIVED' } }),
        fastify.prisma.outlet.count({ where: { tenant: { deletedAt: null } } }),
        fastify.prisma.subscription.findMany({
          where: { tenant: { deletedAt: null } },
          select: { plan: true },
        }),
        fastify.prisma.tenant.findMany({
          where: { deletedAt: null, subscription: null },
          select: { plan: true },
        }),
      ]);

    const prices = priceMap(landing);
    const statusCount = (status: string) =>
      grouped.find((g) => g.status === status)?._count._all ?? 0;

    const mrr =
      subscriptions.reduce((sum, s) => sum + (prices[s.plan] ?? getPlan(s.plan).mrr), 0) +
      withoutSubscription.reduce((sum, t) => sum + (prices[t.plan] ?? getPlan(t.plan).mrr), 0);

    return {
      total,
      active: statusCount('ACTIVE'),
      trialing: statusCount('TRIALING'),
      suspended: statusCount('SUSPENDED'),
      cancelled: statusCount('CANCELLED'),
      archived,
      totalOutlets,
      mrr,
      generatedAt: new Date().toISOString(),
    };
  });

  // GET /api/tenants — paginated, searchable tenant directory
  fastify.get('/', { preHandler: guard }, async (request: FastifyRequest) => {
    const query = listQuerySchema.parse(request.query);
    const where = buildWhere(query);
    const skip = (query.page - 1) * query.pageSize;

    const [landing, result] = await Promise.all([
      getLandingContent(fastify.prisma),
      fastify.prisma.$transaction([
        fastify.prisma.tenant.count({ where }),
        fastify.prisma.tenant.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: query.pageSize,
          include: tenantDetailInclude,
        }),
      ]),
    ]);

    const [total, tenants] = result;
    const prices = priceMap(landing);

    return {
      data: tenants.map((t) => toDto(t, prices)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  });

  // GET /api/tenants/:id
  fastify.get('/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const [tenant, landing] = await Promise.all([
      fastify.prisma.tenant.findFirst({
        where: { id, deletedAt: null },
        include: tenantDetailInclude,
      }),
      getLandingContent(fastify.prisma),
    ]);

    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });
    return toDto(tenant, priceMap(landing));
  });

  // GET /api/tenants/:id/audit — recent lifecycle audit trail
  fastify.get('/:id/audit', { preHandler: guard }, async (request: FastifyRequest) => {
    const { id } = request.params as { id: string };
    const query = auditQuerySchema.parse(request.query);

    const [total, logs] = await fastify.prisma.$transaction([
      fastify.prisma.tenantAuditLog.count({ where: { tenantId: id } }),
      fastify.prisma.tenantAuditLog.findMany({
        where: { tenantId: id },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      data: logs,
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    };
  });

  // PUT /api/tenants/:id — update name/plan/status
  fastify.put('/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateTenantSchema.parse(request.body);

    const exists = await fastify.prisma.tenant.findFirst({
      where: { id },
      select: { id: true, status: true, plan: true, deletedAt: true },
    });
    if (!exists) {
      return reply.status(404).send({ error: 'Tenant not found' });
    }

    const isArchived = !!exists.deletedAt || exists.status === 'ARCHIVED';
    if (isArchived && body.status !== 'ACTIVE' && body.status !== 'TRIALING') {
      return reply.status(409).send({
        error: 'Tenant is archived. Set status to ACTIVE or TRIALING to restore it.',
      });
    }

    // Refuse downgrades that would leave the tenant above its new limits.
    if (body.plan && body.plan !== exists.plan) {
      const limits = getPlanLimits(body.plan);
      const label = getPlan(body.plan).label;

      if (limits.outlets !== null) {
        const outletCount = await fastify.prisma.outlet.count({ where: { tenantId: id } });
        if (outletCount > limits.outlets) {
          return reply.status(409).send({
            error: 'Plan limit exceeded',
            code: 'PLAN_LIMIT_OUTLETS',
            message: `This tenant has ${outletCount} outlets; the ${label} plan allows ${limits.outlets}.`,
          });
        }
      }

      if (limits.users !== null) {
        const [userCount, inviteCount] = await Promise.all([
          fastify.prisma.user.count({ where: { tenantId: id, active: true } }),
          fastify.prisma.invite.count({
            where: { tenantId: id, acceptedAt: null, expiresAt: { gt: new Date() } },
          }),
        ]);
        const usedSeats = userCount + inviteCount;
        if (usedSeats > limits.users) {
          return reply.status(409).send({
            error: 'Plan limit exceeded',
            code: 'PLAN_LIMIT_USERS',
            message: `This tenant has ${usedSeats} user seat(s) in use; the ${label} plan allows ${limits.users}.`,
          });
        }
      }
    }

    await fastify.prisma.$transaction(async (tx) => {
      if (body.name) {
        await tx.tenant.update({ where: { id }, data: { name: body.name } });
      }

      if (body.plan && body.plan !== exists.plan) {
        const nextStatus =
          body.status === 'TRIALING' || (!body.status && exists.status === 'TRIALING')
            ? 'TRIAL'
            : 'ACTIVE';

        await tx.subscription.upsert({
          where: { tenantId: id },
          create: {
            tenantId: id,
            plan: body.plan,
            status: nextStatus,
            trialEndsAt: nextStatus === 'TRIAL' ? computeTrialEndsAt() : null,
          },
          update: { plan: body.plan },
        });
        await tx.tenant.update({ where: { id }, data: { plan: body.plan } });
        await tx.tenantAuditLog.create({
          data: {
            tenantId: id,
            actorId: request.user.id,
            action: 'PLAN_CHANGED',
            reason: body.reason || 'manual',
            metadata: { from: exists.plan, to: body.plan },
          },
        });
      }

      if (body.status && body.status !== exists.status) {
        await changeTenantStatus(tx, {
          tenantId: id,
          status: body.status,
          reason: body.reason || 'manual',
          actorId: request.user.id,
        });

        // Keep the subscription row aligned with the trial/active tenant state.
        if (body.status === 'ACTIVE') {
          await tx.subscription.updateMany({
            where: { tenantId: id },
            data: { status: 'ACTIVE', trialEndsAt: null },
          });
        } else if (body.status === 'TRIALING') {
          await tx.subscription.updateMany({
            where: { tenantId: id },
            data: { status: 'TRIAL', trialEndsAt: computeTrialEndsAt() },
          });
        }
      }
    });

    if (body.status === 'ARCHIVED') {
      return { success: true, archived: true, tenantId: id, status: 'ARCHIVED' };
    }

    const [tenant, landing] = await Promise.all([
      fastify.prisma.tenant.findFirst({
        where: { id, deletedAt: null },
        include: tenantDetailInclude,
      }),
      getLandingContent(fastify.prisma),
    ]);
    return tenant ? toDto(tenant, priceMap(landing)) : { success: true, tenantId: id };
  });

  // POST /api/tenants/:id/trial/extend — add days to the current trial
  fastify.post('/:id/trial/extend', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = extendTrialSchema.parse(request.body || {});

    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, plan: true },
    });
    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });

    const subscription = await fastify.prisma.subscription.findUnique({
      where: { tenantId: id },
      select: { trialEndsAt: true },
    });

    const now = new Date();
    const base =
      subscription?.trialEndsAt && new Date(subscription.trialEndsAt).getTime() > now.getTime()
        ? new Date(subscription.trialEndsAt)
        : now;
    const nextTrialEnd = new Date(base.getTime() + body.days * 24 * 60 * 60 * 1000);

    await fastify.prisma.$transaction(async (tx) => {
      await tx.subscription.upsert({
        where: { tenantId: id },
        create: { tenantId: id, plan: tenant.plan, status: 'TRIAL', trialEndsAt: nextTrialEnd },
        update: { status: 'TRIAL', trialEndsAt: nextTrialEnd },
      });

      // Do not silently unsuspend a tenant; only live tenants become TRIALING.
      if (['ACTIVE', 'TRIALING'].includes(tenant.status)) {
        await changeTenantStatus(tx, {
          tenantId: id,
          status: 'TRIALING',
          reason: 'trial extended',
          actorId: request.user.id,
        });
      }

      await tx.tenantAuditLog.create({
        data: {
          tenantId: id,
          actorId: request.user.id,
          action: 'TRIAL_EXTENDED',
          reason: 'manual',
          metadata: {
            days: body.days,
            from: subscription?.trialEndsAt ? new Date(subscription.trialEndsAt).toISOString() : null,
            to: nextTrialEnd.toISOString(),
          },
        },
      });
    });

    const [updated, landing] = await Promise.all([
      fastify.prisma.tenant.findFirst({ where: { id, deletedAt: null }, include: tenantDetailInclude }),
      getLandingContent(fastify.prisma),
    ]);
    return updated ? toDto(updated, priceMap(landing)) : { success: true, tenantId: id };
  });

  // POST /api/tenants/:id/trial/end — end the trial immediately
  fastify.post('/:id/trial/end', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, plan: true },
    });
    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });

    const now = new Date();
    await fastify.prisma.$transaction(async (tx) => {
      await tx.subscription.upsert({
        where: { tenantId: id },
        create: { tenantId: id, plan: tenant.plan, status: 'EXPIRED', trialEndsAt: now },
        update: { status: 'EXPIRED', trialEndsAt: now },
      });

      if (tenant.status === 'TRIALING') {
        await changeTenantStatus(tx, {
          tenantId: id,
          status: 'ACTIVE',
          reason: 'trial ended',
          actorId: request.user.id,
        });
      }

      await tx.tenantAuditLog.create({
        data: {
          tenantId: id,
          actorId: request.user.id,
          action: 'TRIAL_ENDED',
          reason: 'manual',
          metadata: { at: now.toISOString() },
        },
      });
    });

    const [updated, landing] = await Promise.all([
      fastify.prisma.tenant.findFirst({ where: { id, deletedAt: null }, include: tenantDetailInclude }),
      getLandingContent(fastify.prisma),
    ]);
    return updated ? toDto(updated, priceMap(landing)) : { success: true, tenantId: id };
  });

  // DELETE /api/tenants/:id — archive (soft delete)
  fastify.delete('/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = archiveTenantSchema.parse(request.body || {});

    const exists = await fastify.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!exists) {
      return reply.status(404).send({ error: 'Tenant not found' });
    }

    await fastify.prisma.$transaction(async (tx) => {
      await changeTenantStatus(tx, {
        tenantId: id,
        status: 'ARCHIVED',
        reason: body.reason || 'archived by admin',
        actorId: request.user.id,
      });
    });

    return { success: true, archived: true, tenantId: id };
  });
}
