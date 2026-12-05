// BoliFlow API — Billing helpers
// Swipe has no subscriptions: a completed payment grants a paid period.

import { PrismaClient, PlanType } from '@prisma/client';
import { getPlan, getPlanLimits } from '../config/plans';
import { changeTenantStatus } from './tenant-lifecycle';

export const PERIOD_DAYS: Record<string, number> = {
  MONTH: 30,
  YEAR: 365,
};

export function periodLabel(period: string): string {
  return period === 'YEAR' ? '12 months' : '1 month';
}

export function amountForPeriod(monthlyPrice: number, period: string): number {
  const multiplier = period === 'YEAR' ? 10 : 1; // annual = 2 months free
  return Math.round(monthlyPrice * multiplier * 100) / 100;
}

export type PlanFitResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

export async function assertPlanFits(
  prisma: PrismaClient,
  tenantId: string,
  plan: PlanType
): Promise<PlanFitResult> {
  const limits = getPlanLimits(plan);
  const label = getPlan(plan).label;

  if (limits.outlets !== null) {
    const outlets = await prisma.outlet.count({ where: { tenantId } });
    if (outlets > limits.outlets) {
      return {
        ok: false,
        code: 'PLAN_LIMIT_OUTLETS',
        message: `This workspace has ${outlets} outlets; the ${label} plan allows ${limits.outlets}. Remove outlets before choosing this plan.`,
      };
    }
  }

  if (limits.users !== null) {
    const [users, invites] = await Promise.all([
      prisma.user.count({ where: { tenantId, active: true } }),
      prisma.invite.count({
        where: { tenantId, acceptedAt: null, expiresAt: { gt: new Date() } },
      }),
    ]);
    const seats = users + invites;
    if (seats > limits.users) {
      return {
        ok: false,
        code: 'PLAN_LIMIT_USERS',
        message: `This workspace uses ${seats} user seats; the ${label} plan allows ${limits.users}. Remove users before choosing this plan.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Idempotently marks an order paid and grants/extend the paid period.
 * Returns false when the order was already handled.
 */
export async function fulfilPaidOrder(
  prisma: PrismaClient,
  orderId: string,
  paymentId: string | null,
  raw: unknown
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.billingOrder.findUnique({ where: { id: orderId } });
    if (!order || order.status === 'PAID') return false;

    const claimed = await tx.billingOrder.updateMany({
      where: { id: orderId, status: 'PENDING' },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        ...(paymentId ? { swipePaymentId: paymentId } : {}),
        raw: raw as any,
      },
    });
    if (claimed.count === 0) return false;

    const now = new Date();
    const existing = await tx.subscription.findUnique({ where: { tenantId: order.tenantId } });
    const base =
      existing?.periodEndsAt && new Date(existing.periodEndsAt).getTime() > now.getTime()
        ? new Date(existing.periodEndsAt)
        : now;
    const days = PERIOD_DAYS[order.period] || PERIOD_DAYS.MONTH;
    const periodEndsAt = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

    await tx.subscription.upsert({
      where: { tenantId: order.tenantId },
      create: {
        tenantId: order.tenantId,
        plan: order.plan,
        status: 'ACTIVE',
        trialEndsAt: null,
        periodEndsAt,
      },
      update: {
        plan: order.plan,
        status: 'ACTIVE',
        trialEndsAt: null,
        periodEndsAt,
      },
    });

    await tx.tenant.update({
      where: { id: order.tenantId },
      data: { plan: order.plan },
    });

    await changeTenantStatus(tx, {
      tenantId: order.tenantId,
      status: 'ACTIVE',
      reason: 'payment completed',
      actorId: null,
      metadata: { orderId: order.id, plan: order.plan, period: order.period },
    });

    await tx.tenantAuditLog.create({
      data: {
        tenantId: order.tenantId,
        action: 'PAYMENT_COMPLETED',
        reason: 'swipe',
        metadata: {
          orderId: order.id,
          paymentId: paymentId || order.swipePaymentId || null,
          plan: order.plan,
          period: order.period,
          amount: order.amount,
          currency: order.currency,
        },
      },
    });

    return true;
  });
}

export async function findOrderBySwipeIds(
  prisma: PrismaClient,
  paymentId?: string | null,
  reference?: string | null
) {
  if (paymentId) {
    const byPayment = await prisma.billingOrder.findUnique({ where: { swipePaymentId: paymentId } });
    if (byPayment) return byPayment;
  }
  if (reference) {
    return prisma.billingOrder.findUnique({ where: { swipeReference: reference } });
  }
  return null;
}
