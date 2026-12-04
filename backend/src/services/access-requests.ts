// BoliFlow API — Access requests
// Shared by the public access-request forms (landing page, onboarding).

import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { emailService } from './email';
import { logger } from '../utils/logger';

export const accessRequestSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email(),
  businessName: z.string().min(1, 'Business name is required'),
  phone: z.string().optional(),
});

export type AccessRequestInput = z.infer<typeof accessRequestSchema>;

export async function isEmailFlagged(
  prisma: PrismaClient,
  email: string
): Promise<{ flagged: boolean; flagReason: string | null }> {
  const existingUser = await prisma.user.findUnique({
    where: { email },
    include: { tenant: true },
  });

  if (!existingUser) return { flagged: false, flagReason: null };
  if (existingUser.active === false) {
    return { flagged: true, flagReason: 'Account was previously removed' };
  }

  const tenant = existingUser.tenant;
  if (tenant?.deletedAt || tenant?.status === 'SUSPENDED' || tenant?.status === 'CANCELLED' || tenant?.status === 'ARCHIVED') {
    return { flagged: true, flagReason: 'Account was previously suspended' };
  }

  return { flagged: false, flagReason: null };
}

export type CreateAccessRequestResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string };

export async function createAccessRequest(
  prisma: PrismaClient,
  body: AccessRequestInput,
  ip: string
): Promise<CreateAccessRequestResult> {
  const existing = await prisma.accessRequest.findFirst({
    where: { email: body.email, status: 'PENDING' },
  });
  if (existing) {
    return { ok: false, status: 409, error: 'A request is already pending for this email' };
  }

  const { flagged, flagReason } = await isEmailFlagged(prisma, body.email);

  const accessRequest = await prisma.accessRequest.create({
    data: {
      name: body.name,
      email: body.email,
      businessName: body.businessName,
      phone: body.phone || null,
      flagged,
      flagReason,
    },
  });

  logger.auth({ action: 'access_request_submitted', userId: body.email, ip });
  emailService.sendAccessRequestReceived(body.email, body.name, body.businessName).catch(() => {});

  return { ok: true, id: accessRequest.id };
}
