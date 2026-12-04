// BoliFlow API — Lifecycle Scheduler
// Daily inactivity enforcement + orphan-tenant cleanup.

import cron from 'node-cron';
import { emailService } from './email';
import { changeTenantStatus, purgeExpiredArchivedTenants } from './tenant-lifecycle';

const INACTIVITY_WARN_DAYS = 15;
const INACTIVITY_SUSPEND_DAYS = 20; // 15 + 5 grace
const TENANT_RETENTION_DAYS = Number(process.env.TENANT_RETENTION_DAYS) || 30;

export async function runInactivityCheck(prisma: any) {
  const now = Date.now();
  const warnCutoff = new Date(now - INACTIVITY_WARN_DAYS * 24 * 60 * 60 * 1000);
  const suspendCutoff = new Date(now - INACTIVITY_SUSPEND_DAYS * 24 * 60 * 60 * 1000);

  // ── 1. Warn tenants inactive for 15+ days (not yet warned) ──
  const warnCandidates = await prisma.tenant.findMany({
    where: {
      status: 'ACTIVE',
      deletedAt: null,
      inactivityWarnedAt: null,
      OR: [
        { lastActivityAt: { lt: warnCutoff } },
        { lastActivityAt: null, createdAt: { lt: warnCutoff } },
      ],
    },
    include: { users: { where: { role: { in: ['MANAGER', 'OWNER'] } }, take: 1 } },
  });

  for (const tenant of warnCandidates) {
    const owner = tenant.users[0];
    if (owner) {
      emailService.sendInactivityWarning(owner.email, owner.name, tenant.name, INACTIVITY_WARN_DAYS).catch(() => {});
    }
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { inactivityWarnedAt: new Date() },
    });
  }

  // ── 2. Suspend tenants inactive for 20+ days ──
  const suspendCandidates = await prisma.tenant.findMany({
    where: {
      status: 'ACTIVE',
      deletedAt: null,
      OR: [
        { lastActivityAt: { lt: suspendCutoff } },
        { lastActivityAt: null, createdAt: { lt: suspendCutoff } },
      ],
    },
    include: { users: { where: { role: { in: ['MANAGER', 'OWNER'] } }, take: 1 } },
  });

  for (const tenant of suspendCandidates) {
    const owner = tenant.users[0];
    if (owner) {
      emailService.sendAccountSuspended(owner.email, owner.name, tenant.name).catch(() => {});
    }
    await changeTenantStatus(prisma, {
      tenantId: tenant.id,
      status: 'SUSPENDED',
      reason: 'inactivity',
      metadata: { automatic: true, inactiveDays: INACTIVITY_SUSPEND_DAYS },
    });
  }

  // ── 3. Orphan cleanup: tenants from access requests with no users + expired invite ──
  const orphanRequests = await prisma.accessRequest.findMany({
    where: {
      status: 'APPROVED',
      tenantId: { not: null },
    },
    include: { tenant: { include: { _count: { select: { users: true } } } } },
  });

  for (const req of orphanRequests) {
    if (!req.tenant) continue;
    if (req.tenant.deletedAt) continue;
    if (req.tenant._count.users > 0) continue;

    const expiredInvite = await prisma.invite.findFirst({
      where: {
        tenantId: req.tenantId,
        acceptedAt: null,
        expiresAt: { lt: new Date() },
      },
    });

    if (!expiredInvite) continue;

    // Delete orphan tenant and revert request
    await prisma.tenant.delete({ where: { id: req.tenantId } }).catch(() => {});
    await prisma.accessRequest.update({
      where: { id: req.id },
      data: { status: 'REJECTED', rejectedAt: new Date(), tenantId: null },
    }).catch(() => {});
  }

  if (warnCandidates.length || suspendCandidates.length) {
    console.log(`[Scheduler] inactivity: ${warnCandidates.length} warned, ${suspendCandidates.length} suspended`);
  }
}

export async function runRetentionPurge(prisma: any) {
  const purged = await purgeExpiredArchivedTenants(prisma, TENANT_RETENTION_DAYS);
  if (purged) {
    console.log(`[Scheduler] retention: purged ${purged} archived tenant(s)`);
  }
}

export function startScheduler(prisma: any) {
  // Run daily at 00:00
  cron.schedule('0 0 * * *', async () => {
    try {
      await runInactivityCheck(prisma);
    } catch (err: any) {
      console.error('[Scheduler] inactivity check failed:', err.message);
    }
    try {
      await runRetentionPurge(prisma);
    } catch (err: any) {
      console.error('[Scheduler] retention purge failed:', err.message);
    }
  });

  // Run once at boot (to catch up after downtime)
  setTimeout(async () => {
    try {
      await runInactivityCheck(prisma);
    } catch (err: any) {
      console.error('[Scheduler] boot inactivity check failed:', err.message);
    }
    try {
      await runRetentionPurge(prisma);
    } catch (err: any) {
      console.error('[Scheduler] boot retention purge failed:', err.message);
    }
  }, 30 * 1000);

  console.log(`[Scheduler] inactivity + retention jobs started (daily at 00:00, retention ${TENANT_RETENTION_DAYS}d)`);
}
