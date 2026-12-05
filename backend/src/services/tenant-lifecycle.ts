// BoliFlow API — Tenant lifecycle helpers
// Centralises status transitions so suspension metadata and the audit trail
// stay consistent across the admin API and the inactivity scheduler.

import { Prisma, PrismaClient, TenantStatus } from '@prisma/client';

type TenantDb = Prisma.TransactionClient | PrismaClient;

export interface TenantBlockState {
  deletedAt?: Date | null;
  status?: string;
  subscription?: { status?: string; trialEndsAt?: Date | null; periodEndsAt?: Date | null } | null;
}

/**
 * Returns why a tenant may not use the product, or null when it is allowed.
 * Used by login, refresh and the frontend subscription check so trial and
 * suspension rules stay consistent.
 */
export function getTenantBlockReason(
  tenant: TenantBlockState | null | undefined
): { reason: string; message: string } | null {
  if (!tenant) return null;
  if (tenant.deletedAt || tenant.status === 'ARCHIVED') {
    return { reason: 'archived', message: 'This account has been archived. Please contact support.' };
  }
  if (tenant.status === 'SUSPENDED') {
    return { reason: 'suspended', message: 'Your account has been suspended. Please contact support.' };
  }
  if (tenant.status === 'CANCELLED') {
    return { reason: 'cancelled', message: 'This account has been cancelled. Please contact support.' };
  }

  const sub = tenant.subscription;
  if (sub?.status === 'EXPIRED') {
    return { reason: 'expired', message: 'Your subscription has expired. Please renew to continue.' };
  }
  if (sub?.status === 'TRIAL' && sub.trialEndsAt && new Date(sub.trialEndsAt).getTime() < Date.now()) {
    return { reason: 'trial_expired', message: 'Your trial has expired. Please upgrade to continue.' };
  }
  if (sub?.status === 'ACTIVE' && sub.periodEndsAt && new Date(sub.periodEndsAt).getTime() < Date.now()) {
    return { reason: 'expired', message: 'Your subscription has ended. Please renew to continue.' };
  }

  return null;
}

export interface ChangeTenantStatusInput {
  tenantId: string;
  status: TenantStatus;
  reason?: string | null;
  actorId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Updates a tenant's status, maintaining suspendedAt/suspendedReason and
 * deletedAt, and writes a TenantAuditLog row in the same transaction.
 * Returns the updated tenant, or null when the status did not change.
 */
export async function changeTenantStatus(db: TenantDb, input: ChangeTenantStatusInput) {
  const current = await db.tenant.findUnique({
    where: { id: input.tenantId },
    select: { id: true, status: true },
  });
  if (!current) return null;
  if (current.status === input.status) return null;

  const now = new Date();
  const data: Prisma.TenantUpdateInput = { status: input.status };

  if (input.status === 'ARCHIVED') {
    data.deletedAt = now;
    data.suspendedAt = null;
    data.suspendedReason = null;
  } else {
    // Reactivating (or moving back to any live state) clears suspension and
    // archive markers.
    data.deletedAt = null;
    if (input.status === 'SUSPENDED') {
      data.suspendedAt = now;
      data.suspendedReason = input.reason || null;
    } else {
      data.suspendedAt = null;
      data.suspendedReason = null;
    }
  }

  const tenant = await db.tenant.update({ where: { id: input.tenantId }, data });

  await db.tenantAuditLog.create({
    data: {
      tenantId: input.tenantId,
      actorId: input.actorId || null,
      action: 'STATUS_CHANGED',
      fromStatus: current.status,
      toStatus: input.status,
      reason: input.reason || null,
      metadata: input.metadata,
    },
  });

  return tenant;
}

/**
 * Permanently removes tenants archived longer than `retentionDays` ago.
 * Individual failures are logged and skipped so one bad tenant cannot stop
 * the rest of the purge.
 */
export async function purgeExpiredArchivedTenants(
  prisma: PrismaClient,
  retentionDays: number
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const candidates = await prisma.tenant.findMany({
    where: { status: 'ARCHIVED', deletedAt: { lt: cutoff } },
    select: { id: true, name: true },
  });

  let purged = 0;
  for (const tenant of candidates) {
    try {
      await prisma.tenant.delete({ where: { id: tenant.id } });
      purged++;
      console.log(`[Retention] Hard-deleted archived tenant "${tenant.name}" (${tenant.id})`);
    } catch (err: any) {
      console.error(`[Retention] Failed to purge tenant ${tenant.id}: ${err.message}`);
    }
  }
  return purged;
}
