// BoliFlow API — Tenant lifecycle helpers
// Centralises status transitions so suspension metadata and the audit trail
// stay consistent across the admin API and the inactivity scheduler.

import { Prisma, PrismaClient, TenantStatus } from '@prisma/client';

type TenantDb = Prisma.TransactionClient | PrismaClient;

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
