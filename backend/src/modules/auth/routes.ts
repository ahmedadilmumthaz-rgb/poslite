// BoliFlow API — Auth Module
// With account lockout and password validation

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { emailService } from '../../services/email';
import { logger } from '../../utils/logger';
import { getEnv } from '../../config/env';
import { getRedisClient } from '../../config/redis';
import { getPlan, getPlanLimits } from '../../config/plans';
import { getTenantBlockReason } from '../../services/tenant-lifecycle';

// Strong password: 8+ chars, 1 uppercase, 1 lowercase, 1 number
const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  name: z.string().min(2, 'Name must be at least 2 characters'),
  tenantSlug: z.string().optional(),
});

// ── Login throttling / account lockout ──
// Backed by Redis when available (survives restarts, shared across instances),
// with a per-process in-memory fallback when Redis is not configured.

const MAX_LOGIN_ATTEMPTS_PER_MINUTE = 10;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000; // 15 minutes

const memLoginAttempts = new Map<string, { count: number; resetAt: number }>();
const memLockouts = new Map<string, number>();
const memFailedAttempts = new Map<string, number>();

async function checkLoginRateLimit(ip: string): Promise<boolean> {
  const redis = getRedisClient();
  if (redis?.status === 'ready') {
    try {
      const key = `bf:login:rl:${ip}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 60);
      return count <= MAX_LOGIN_ATTEMPTS_PER_MINUTE;
    } catch {
      // fall through to memory
    }
  }

  const now = Date.now();
  const record = memLoginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    memLoginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (record.count >= MAX_LOGIN_ATTEMPTS_PER_MINUTE) return false;
  record.count++;
  return true;
}

async function lockAccount(email: string): Promise<void> {
  const redis = getRedisClient();
  if (redis?.status === 'ready') {
    try {
      await redis.set(`bf:lockout:${email}`, '1', 'PX', LOCKOUT_MS);
      await redis.del(`bf:failed:${email}`);
      return;
    } catch {
      // fall through to memory
    }
  }
  memLockouts.set(email, Date.now() + LOCKOUT_MS);
  memFailedAttempts.delete(email);
}

async function recordFailure(email: string): Promise<void> {
  const redis = getRedisClient();
  if (redis?.status === 'ready') {
    try {
      const key = `bf:failed:${email}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.pexpire(key, LOCKOUT_MS);
      if (count >= MAX_ATTEMPTS) await lockAccount(email);
      return;
    } catch {
      // fall through to memory
    }
  }

  const count = (memFailedAttempts.get(email) || 0) + 1;
  if (count >= MAX_ATTEMPTS) await lockAccount(email);
  else memFailedAttempts.set(email, count);
}

async function isLocked(email: string): Promise<boolean> {
  const redis = getRedisClient();
  if (redis?.status === 'ready') {
    try {
      return (await redis.exists(`bf:lockout:${email}`)) === 1;
    } catch {
      // fall through to memory
    }
  }

  const until = memLockouts.get(email);
  if (!until) return false;
  if (Date.now() > until) {
    memLockouts.delete(email);
    memFailedAttempts.delete(email);
    return false;
  }
  return true;
}

async function clearLoginState(email: string): Promise<void> {
  const redis = getRedisClient();
  if (redis?.status === 'ready') {
    try {
      await redis.del(`bf:lockout:${email}`, `bf:failed:${email}`);
      return;
    } catch {
      // fall through to memory
    }
  }
  memLockouts.delete(email);
  memFailedAttempts.delete(email);
}

export async function authRoutes(fastify: FastifyInstance) {
  const env = getEnv();

  // ── POST /api/auth/login ──
  fastify.post('/login', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = loginSchema.parse(request.body);

    // IP-level rate limit
    const ip = request.ip;
    if (!(await checkLoginRateLimit(ip))) {
      return reply.status(429).send({
        error: 'Too many requests',
        message: 'Too many login attempts. Please try again later.',
      });
    }

    // Account-level lockout
    if (await isLocked(body.email)) {
      return reply.status(429).send({
        error: 'Account locked',
        message: 'Account temporarily locked due to too many failed attempts. Try again in 15 minutes.',
      });
    }

    const user = await fastify.prisma.user.findUnique({
      where: { email: body.email },
      include: { tenant: { include: { subscription: true } } },
    });

    if (!user || !user.active || user.tenant.deletedAt || user.tenant.status === 'ARCHIVED') {
      await recordFailure(body.email);
      logger.auth({ action: 'login_failed', userId: body.email, ip, error: 'invalid_credentials' });
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(body.password, user.password);
    if (!validPassword) {
      await recordFailure(body.email);
      logger.auth({ action: 'login_failed', userId: user.id, tenantId: user.tenantId, ip, error: 'invalid_password' });
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const tenantStatus = user.tenant.status;
    if (tenantStatus === 'SUSPENDED' || tenantStatus === 'CANCELLED') {
      const blocked = {
        reason: tenantStatus === 'SUSPENDED' ? 'suspended' : 'cancelled',
        message: tenantStatus === 'SUSPENDED'
          ? 'Your account has been suspended. Please contact support.'
          : 'This account has been cancelled. Please contact support.',
      };
      logger.auth({ action: 'login_blocked', userId: user.id, tenantId: user.tenantId, ip, error: blocked.reason });
      return reply.status(403).send({ error: 'Subscription inactive', ...blocked });
    }

    // Success — clear lockout and attempt counter
    await clearLoginState(body.email);
    logger.auth({ action: 'login_success', userId: user.id, tenantId: user.tenantId, ip });

    // Track tenant activity (inactivity enforcement)
    fastify.prisma.tenant.update({
      where: { id: user.tenantId },
      data: { lastActivityAt: new Date() },
    }).catch(() => {});

    const token = fastify.jwt.sign({
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      purpose: 'access',
    });

    const refreshToken = fastify.jwt.sign(
      { id: user.id, tenantId: user.tenantId, purpose: 'refresh' },
      { expiresIn: '30d', key: env.REFRESH_TOKEN_SECRET }
    );

    return {
      accessToken: token,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        plan: user.tenant.plan,
        status: user.tenant.status,
      },
    };
  });

  // ── POST /api/auth/register ── DISABLED (invite only) ──
  fastify.post('/register', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.status(403).send({ error: 'Public registration is disabled. Please request an invite from your team admin.' });
  });

  // ── GET /api/auth/me ──
  fastify.get('/me', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await fastify.prisma.user.findUnique({
      where: { id: request.user.id },
      include: { tenant: true },
    });

    if (!user) {
      return reply.status(404).send({ error: 'User not found' });
    }

    if (user.tenant.deletedAt || user.tenant.status === 'ARCHIVED') {
      return reply.status(403).send({ error: 'Tenant archived' });
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        plan: user.tenant.plan,
        status: user.tenant.status,
      },
    };
  });

  // ── POST /api/auth/refresh ──
  fastify.post('/refresh', {
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { refreshToken } = request.body as { refreshToken: string };

    if (!refreshToken) {
      return reply.status(400).send({ error: 'Refresh token required' });
    }

    try {
      const decoded = fastify.jwt.verify<{ id: string; tenantId: string; purpose?: string }>(
        refreshToken,
        { key: env.REFRESH_TOKEN_SECRET }
      );

      if (decoded.purpose !== 'refresh' || !decoded.tenantId) {
        return reply.status(401).send({ error: 'Invalid refresh token' });
      }

      const user = await fastify.prisma.user.findUnique({
        where: { id: decoded.id },
        include: { tenant: { include: { subscription: true } } },
      });

      if (!user || !user.active) {
        return reply.status(401).send({ error: 'Invalid refresh token' });
      }

      // Allow expired trials/subscriptions to refresh so the in-app paywall
      // can load. Suspended/cancelled/archived tenants stay blocked.
      if (user.tenant.deletedAt || ['ARCHIVED', 'SUSPENDED', 'CANCELLED'].includes(user.tenant.status)) {
        return reply.status(403).send({
          error: 'Subscription inactive',
          reason: user.tenant.deletedAt || user.tenant.status === 'ARCHIVED' ? 'archived'
            : user.tenant.status === 'SUSPENDED' ? 'suspended' : 'cancelled',
          message: 'This account is not active. Please contact support.',
        });
      }

      const newToken = fastify.jwt.sign({
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        role: user.role,
        purpose: 'access',
      });

      return { accessToken: newToken };
    } catch {
      return reply.status(401).send({ error: 'Invalid refresh token' });
    }
  });

  // ── POST /api/auth/forgot-password ──
  fastify.post('/forgot-password', {
    config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { email } = request.body as { email: string };

    if (!email) {
      return reply.status(400).send({ error: 'Email is required' });
    }

    const user = await fastify.prisma.user.findUnique({ where: { email } });

    // Always return success to prevent email enumeration
    if (!user) {
      return { message: 'If an account exists with that email, a reset link has been sent.' };
    }

    // Generate reset token (valid 1 hour)
    const resetToken = fastify.jwt.sign(
      { id: user.id, purpose: 'password-reset' },
      { expiresIn: '1h' }
    );

    const resetTokenHash = await bcrypt.hash(resetToken, 12);

    await fastify.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetTokenHash,
        passwordResetAt: new Date().toISOString(),
      },
    });

    // Send password reset email
    const emailResult = await emailService.sendPasswordReset(user.email, resetToken, user.name);
    logger.auth({ action: 'password_reset_requested', userId: user.id, ip: request.ip });

    return { message: 'If an account exists with that email, a reset link has been sent.' };
  });

  // ── POST /api/auth/reset-password ──
  fastify.post('/reset-password', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { token, newPassword } = request.body as { token: string; newPassword: string };

    if (!token || !newPassword) {
      return reply.status(400).send({ error: 'Token and new password are required' });
    }

    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Password validation failed',
        message: parsed.error.issues[0].message,
      });
    }

    const users = await fastify.prisma.user.findMany({
      where: { passwordResetToken: { not: null } },
    });

    let matchedUser = null;
    for (const user of users) {
      if (user.passwordResetToken) {
        const valid = await bcrypt.compare(token, user.passwordResetToken);
        if (valid) {
          matchedUser = user;
          break;
        }
      }
    }

    if (!matchedUser) {
      return reply.status(400).send({ error: 'Invalid or expired reset token' });
    }

    const resetTime = new Date(matchedUser.passwordResetAt!).getTime();
    if (Date.now() - resetTime > 60 * 60 * 1000) {
      return reply.status(400).send({ error: 'Reset token has expired' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await fastify.prisma.user.update({
      where: { id: matchedUser.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetAt: null,
      },
    });

    return { message: 'Password reset successful. You can now sign in with your new password.' };
  });

  // ── POST /api/auth/change-password ──
  fastify.post('/change-password', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { currentPassword, newPassword } = request.body as { currentPassword: string; newPassword: string };

    if (!currentPassword || !newPassword) {
      return reply.status(400).send({ error: 'Current and new password are required' });
    }

    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Password validation failed',
        message: parsed.error.issues[0].message,
      });
    }

    const user = await fastify.prisma.user.findUnique({ where: { id: request.user.id } });
    if (!user) return reply.status(404).send({ error: 'User not found' });

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      return reply.status(401).send({ error: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await fastify.prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    // Send security alert email (non-blocking)
    emailService.sendSecurityAlert(
      user.email,
      user.name,
      'Password Changed',
      `Your password was changed at ${new Date().toLocaleString()}. If this wasn't you, contact support immediately.`,
    ).catch(err => logger.warn('auth:security_email_failed', { error: err.message }));

    return { message: 'Password changed successfully' };
  });

  // ── GET /api/auth/subscription-check ──
  fastify.get('/subscription-check', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await fastify.prisma.user.findUnique({
      where: { id: request.user.id },
      include: { tenant: { include: { subscription: true } } },
    });

    if (!user || !user.tenant) {
      return { allowed: true, reason: 'no_tenant' };
    }

    if (user.tenant.deletedAt || user.tenant.status === 'ARCHIVED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'archived',
        message: 'This account has been archived. Please contact support.',
      });
    }

    const tenant = user.tenant as any;
    const subscription = tenant.subscription as any;

    if (tenant.status === 'SUSPENDED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'suspended',
        message: 'Your account has been suspended. Please contact support.',
      });
    }

    if (tenant.status === 'CANCELLED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'cancelled',
        message: 'This account has been cancelled. Please contact support.',
      });
    }

    if (subscription && subscription.status === 'EXPIRED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'expired',
        message: 'Your subscription has expired. Please renew to continue.',
      });
    }

    if (subscription && subscription.status === 'ACTIVE' && subscription.periodEndsAt) {
      const periodEnd = new Date(subscription.periodEndsAt);
      if (periodEnd < new Date()) {
        return reply.status(403).send({
          allowed: false,
          reason: 'expired',
          message: 'Your subscription has ended. Please renew to continue.',
          periodEndsAt: subscription.periodEndsAt,
        });
      }

      const daysLeft = Math.ceil((periodEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      return {
        allowed: true,
        reason: 'active',
        plan: tenant.plan,
        periodEndsAt: subscription.periodEndsAt,
        daysLeft,
        warning: daysLeft <= 3,
      };
    }

    if (subscription && subscription.status === 'TRIAL' && subscription.trialEndsAt) {
      const trialEnds = new Date(subscription.trialEndsAt);
      if (trialEnds < new Date()) {
        return reply.status(403).send({
          allowed: false,
          reason: 'trial_expired',
          message: 'Your trial has expired. Please upgrade to continue.',
          trialEndsAt: subscription.trialEndsAt,
        });
      }

      const daysLeft = Math.ceil((trialEnds.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

      return {
        allowed: true,
        reason: 'trial_active',
        plan: subscription.plan || 'STANDARD',
        trialEndsAt: subscription.trialEndsAt,
        daysLeft,
        warning: daysLeft <= 3,
      };
    }

    return {
      allowed: true,
      reason: 'active',
      plan: tenant.plan,
      status: tenant.status,
    };
  });

  // ── POST /api/auth/invite — Send team member invite ──
  const inviteSchema = z.object({
    email: z.string().email(),
    name: z.string().optional(),
    role: z.enum(['SUPER_ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'KITCHEN']).default('MANAGER'),
    tenantId: z.string().uuid().optional(),
  });

  fastify.post('/invite', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = inviteSchema.parse(request.body);
    const userRole = request.user.role;

    // Resolve target tenant: SUPER_ADMIN may target any tenant, otherwise own tenant
    const tenantId = (userRole === 'SUPER_ADMIN' && body.tenantId) ? body.tenantId : request.user.tenantId;

    // Permission: SUPER_ADMIN any role; MANAGER/OWNER only CASHIER/KITCHEN to own tenant
    if (userRole === 'SUPER_ADMIN') {
      // allowed
    } else if (userRole === 'MANAGER' || userRole === 'OWNER') {
      if (body.role !== 'CASHIER' && body.role !== 'KITCHEN') {
        return reply.status(403).send({ error: 'Managers can only invite Cashier or Kitchen staff' });
      }
    } else {
      return reply.status(403).send({ error: 'You are not allowed to invite team members' });
    }

    // Plan user limit (active users + pending invites)
    const planTenant = await fastify.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { plan: true },
    });
    if (!planTenant) {
      return reply.status(404).send({ error: 'Tenant not found' });
    }
    const userLimits = getPlanLimits(planTenant.plan);
    if (userLimits.users !== null) {
      const [activeUsers, pendingInvites] = await Promise.all([
        fastify.prisma.user.count({ where: { tenantId, active: true } }),
        fastify.prisma.invite.count({
          where: { tenantId, acceptedAt: null, expiresAt: { gt: new Date() } },
        }),
      ]);
      if (activeUsers + pendingInvites >= userLimits.users) {
        return reply.status(403).send({
          error: 'Plan limit reached',
          code: 'PLAN_LIMIT_USERS',
          message: `Your ${getPlan(planTenant.plan).label} plan allows ${userLimits.users} user(s). Upgrade to invite more.`,
        });
      }
    }

    // Check if user already exists
    const existingUser = await fastify.prisma.user.findUnique({
      where: { email: body.email },
    });
    if (existingUser) {
      if (existingUser.active) {
        return reply.status(409).send({ error: 'An active user with this email already exists' });
      } else {
        // User was previously deactivated; remove old record so fresh invite can proceed
        await fastify.prisma.user.delete({ where: { id: existingUser.id } });
      }
    }

    // Check for pending invite
    const existingInvite = await fastify.prisma.invite.findFirst({
      where: { tenantId, email: body.email, acceptedAt: null },
    });
    if (existingInvite) {
      return reply.status(409).send({ error: 'An invite is already pending for this email' });
    }

    // Invalidate old invites for this email
    await fastify.prisma.invite.deleteMany({
      where: { tenantId, email: body.email },
    });

    // Generate token
    const crypto = await import('crypto');
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const invite = await fastify.prisma.invite.create({
      data: {
        tenantId,
        email: body.email,
        name: body.name || null,
        role: body.role,
        token,
        expiresAt,
      },
    });

    // Get tenant name for email
    const tenant = await fastify.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
    });

    // Send invite email (non-blocking)
    emailService.sendTeamInvite(
      body.email,
      body.name || 'Team Member',
      tenant?.name || 'Your Team',
      token,
      body.role,
    ).catch(err => {
      logger.warn('auth:invite_email_failed', { error: err.message });
    });

    return reply.status(201).send({
      message: `Invite sent to ${body.email}`,
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        expiresAt: invite.expiresAt,
      },
    });
  });

  // ── POST /api/auth/accept-invite — Accept invite and create account ──
  const acceptInviteSchema = z.object({
    token: z.string(),
    password: passwordSchema,
    name: z.string().min(2, 'Name must be at least 2 characters'),
  });

  fastify.post('/accept-invite', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = acceptInviteSchema.parse(request.body);

    const invite = await fastify.prisma.invite.findUnique({
      where: { token: body.token },
      include: { tenant: { include: { subscription: true } } },
    });

    if (!invite) {
      return reply.status(404).send({ error: 'Invalid invite link' });
    }

    if (invite.acceptedAt) {
      return reply.status(410).send({ error: 'This invite has already been accepted' });
    }

    if (new Date() > invite.expiresAt) {
      return reply.status(410).send({ error: 'This invite has expired. Please request a new one.' });
    }

    const blocked = getTenantBlockReason(invite.tenant);
    if (blocked) {
      return reply.status(410).send({ error: 'The workspace for this invite is no longer available' });
    }

    // Check email not already registered
    const existingUser = await fastify.prisma.user.findUnique({
      where: { email: invite.email },
    });
    if (existingUser) {
      return reply.status(409).send({ error: 'An account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(body.password, 12);

    // Create user and mark invite as accepted in a transaction
    const user = await fastify.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          tenantId: invite.tenantId,
          name: body.name,
          email: invite.email,
          password: hashedPassword,
          role: invite.role,
        },
        include: { tenant: true },
      });

      await tx.invite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      return newUser;
    });

    const token = fastify.jwt.sign({
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      purpose: 'access',
    });

    const refreshToken = fastify.jwt.sign(
      { id: user.id, tenantId: user.tenantId, purpose: 'refresh' },
      { expiresIn: '30d', key: env.REFRESH_TOKEN_SECRET }
    );

    return reply.status(201).send({
      accessToken: token,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        plan: user.tenant.plan,
        status: user.tenant.status,
      },
    });
  });

  // POST /api/auth/pin-switch — Fast cashier switch at POS counter via 4-digit PIN
  fastify.post('/pin-switch', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const pinSwitchSchema = z.object({
      pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
      userId: z.string().optional(),
    });
    const body = pinSwitchSchema.parse(request.body);
    const tenantId = request.tenantId;

    const where: any = {
      tenantId,
      active: true,
      pin: { not: null },
    };
    if (body.userId) {
      where.id = body.userId;
    }

    const candidates = await fastify.prisma.user.findMany({
      where,
      include: { tenant: { include: { subscription: true } } },
    });

    let matchedUser = null;
    for (const u of candidates) {
      if (!u.pin || getTenantBlockReason(u.tenant)) continue;
      const ok = u.pin.startsWith('$2')
        ? await bcrypt.compare(body.pin, u.pin)
        : u.pin === body.pin;
      if (ok) {
        matchedUser = u;
        break;
      }
    }

    if (!matchedUser) {
      return reply.status(401).send({ error: 'Incorrect 4-digit PIN' });
    }

    const token = fastify.jwt.sign({
      id: matchedUser.id,
      tenantId: matchedUser.tenantId,
      email: matchedUser.email,
      role: matchedUser.role,
      purpose: 'access',
    });

    const refreshToken = fastify.jwt.sign(
      { id: matchedUser.id, tenantId: matchedUser.tenantId, purpose: 'refresh' },
      { expiresIn: '30d', key: env.REFRESH_TOKEN_SECRET }
    );

    return {
      accessToken: token,
      refreshToken,
      user: {
        id: matchedUser.id,
        name: matchedUser.name,
        email: matchedUser.email,
        role: matchedUser.role,
        tenantId: matchedUser.tenantId,
        hasPin: true,
      },
      tenant: {
        id: matchedUser.tenant.id,
        name: matchedUser.tenant.name,
        slug: matchedUser.tenant.slug,
        plan: matchedUser.tenant.plan,
        status: matchedUser.tenant.status,
      },
    };
  });
}
