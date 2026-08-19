// BoliFlow API — Auth Module
// With account lockout and password validation

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { emailService } from '../../services/email';
import { logger } from '../../utils/logger';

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

// ── In-memory rate limiter for login (use Redis in production) ──
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }

  if (record.count >= 10) return false;

  record.count++;
  return true;
}

// ── In-memory account lockout ──
const lockouts = new Map<string, number>();

function lockAccount(email: string) {
  lockouts.set(email, Date.now() + 15 * 60_000); // 15 minutes
}

function isLocked(email: string): boolean {
  const until = lockouts.get(email);
  if (!until) return false;
  if (Date.now() > until) {
    lockouts.delete(email);
    return false;
  }
  return true;
}

export async function authRoutes(fastify: FastifyInstance) {

  // ── POST /api/auth/login ──
  fastify.post('/login', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = loginSchema.parse(request.body);

    // IP-level rate limit
    const ip = request.ip;
    if (!checkLoginRateLimit(ip)) {
      return reply.status(429).send({
        error: 'Too many requests',
        message: 'Too many login attempts. Please try again later.',
      });
    }

    // Account-level lockout
    if (isLocked(body.email)) {
      return reply.status(429).send({
        error: 'Account locked',
        message: 'Account temporarily locked due to too many failed attempts. Try again in 15 minutes.',
      });
    }

    const user = await fastify.prisma.user.findUnique({
      where: { email: body.email },
      include: { tenant: true },
    });

    if (!user || !user.active) {
      lockAccount(body.email);
      logger.auth({ action: 'login_failed', userId: body.email, ip, error: 'invalid_credentials' });
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(body.password, user.password);
    if (!validPassword) {
      lockAccount(body.email);
      logger.auth({ action: 'login_failed', userId: user.id, tenantId: user.tenantId, ip, error: 'invalid_password' });
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    // Success — clear lockout
    lockouts.delete(body.email);
    logger.auth({ action: 'login_success', userId: user.id, tenantId: user.tenantId, ip });

    const token = fastify.jwt.sign({
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
    });

    const refreshToken = fastify.jwt.sign(
      { id: user.id, tenantId: user.tenantId },
      { expiresIn: '30d' }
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

  // ── POST /api/auth/register ──
  fastify.post('/register', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = registerSchema.parse(request.body);

    const existing = await fastify.prisma.user.findUnique({
      where: { email: body.email },
    });

    if (existing) {
      return reply.status(409).send({ error: 'Email already registered' });
    }

    // Create tenant if not provided, otherwise create new
    let tenant;
    if (body.tenantSlug) {
      tenant = await fastify.prisma.tenant.findUnique({
        where: { slug: body.tenantSlug },
      });
      if (!tenant) {
        return reply.status(404).send({ error: 'Tenant not found' });
      }
    } else {
      const slug = body.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '-');
      tenant = await fastify.prisma.tenant.create({
        data: {
          name: body.name + "'s Store",
          slug: slug + '-' + Date.now().toString(36),
          plan: 'FREE',
        },
      });
    }

    const hashedPassword = await bcrypt.hash(body.password, 12);

    const user = await fastify.prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: body.name,
        email: body.email,
        password: hashedPassword,
        role: 'OWNER',
      },
      include: { tenant: true },
    });

    const token = fastify.jwt.sign({
      id: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
    });

    // Send welcome email (non-blocking)
    emailService.sendWelcomeEmail(user.email, user.name, tenant.name).catch(err => {
      logger.warn('auth:welcome_email_failed', { error: err.message });
    });

    return reply.status(201).send({
      accessToken: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
      },
    });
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
      const decoded = fastify.jwt.verify<{ id: string; tenantId: string }>(refreshToken);

      const user = await fastify.prisma.user.findUnique({
        where: { id: decoded.id },
      });

      if (!user || !user.active) {
        return reply.status(401).send({ error: 'Invalid refresh token' });
      }

      const newToken = fastify.jwt.sign({
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        role: user.role,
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
      include: { tenant: true },
    });

    if (!user || !user.tenant) {
      return { allowed: true, reason: 'no_tenant' };
    }

    const tenant = user.tenant as any;

    if (tenant.status === 'SUSPENDED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'suspended',
        message: 'Your account has been suspended. Please contact support.',
      });
    }

    if (tenant.status === 'EXPIRED') {
      return reply.status(403).send({
        allowed: false,
        reason: 'expired',
        message: 'Your subscription has expired. Please renew to continue.',
      });
    }

    if (tenant.plan === 'TRIAL' || !tenant.plan) {
      const trialEnds = tenant.trialEndsAt ? new Date(tenant.trialEndsAt) : null;
      if (trialEnds && trialEnds < new Date()) {
        return reply.status(403).send({
          allowed: false,
          reason: 'trial_expired',
          message: 'Your trial has expired. Please upgrade to continue.',
          trialEndsAt: tenant.trialEndsAt,
        });
      }

      const daysLeft = trialEnds
        ? Math.ceil((trialEnds.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;

      return {
        allowed: true,
        reason: 'trial_active',
        plan: tenant.plan || 'TRIAL',
        trialEndsAt: tenant.trialEndsAt,
        daysLeft,
        warning: daysLeft !== null && daysLeft <= 3,
      };
    }

    return {
      allowed: true,
      reason: 'active',
      plan: tenant.plan,
      status: tenant.status,
    };
  });
}
