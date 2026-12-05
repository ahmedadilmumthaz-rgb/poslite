// BoliFlow API — Main Application Entry Point

import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import { loadEnv } from './config/env';
import { prismaPlugin } from './plugins/prisma';
import { authPlugin } from './plugins/auth';
import { permissionsPlugin } from './plugins/permissions';
import { connectRedis, closeRedis } from './config/redis';
import { tenantMiddleware } from './middleware/tenant';
import { auditMiddleware } from './middleware/audit';
import { authRoutes } from './modules/auth/routes';
import { productRoutes } from './modules/products/routes';
import { categoryRoutes } from './modules/categories/routes';
import { customerRoutes } from './modules/customers/routes';
import { orderRoutes } from './modules/orders/routes';
import { shiftRoutes } from './modules/shifts/routes';
import { reportRoutes } from './modules/reports/routes';
import { onboardingRoutes } from './modules/onboarding/routes';
import { emailSettingsRoutes } from './modules/email-settings/routes';
import { adminRoutes } from './modules/admin/routes';
import { uploadRoutes } from './modules/uploads/routes';
import { tenantRoutes } from './modules/tenants/routes';
import { userRoutes } from './modules/users/routes';
import { accessRequestRoutes, accessRequestAdminRoutes } from './modules/access-requests/routes';
import { upgradeRequestRoutes, upgradeRequestAdminRoutes } from './modules/upgrade-requests/routes';
import { outletRoutes } from './modules/outlets/routes';
import { platformAssetRoutes } from './modules/platform-assets/routes';
import { expenseRoutes } from './modules/expenses/routes';
import { timeclockRoutes } from './modules/timeclock/routes';
import { supplierRoutes } from './modules/suppliers/routes';
import { purchaseOrderRoutes } from './modules/purchase-orders/routes';
import { stockTransferRoutes } from './modules/stock-transfers/routes';
import { giftCardRoutes } from './modules/gift-cards/routes';
import { reservationRoutes } from './modules/reservations/routes';
import { eventRoutes } from './modules/events/routes';
import { landingPublicRoutes, landingAdminRoutes } from './modules/landing/routes';
import { billingRoutes, billingAdminRoutes } from './modules/billing/routes';
import { emailService } from './services/email';
import { ensureBucket } from './services/storage';
import { startScheduler } from './services/scheduler';
import { ZodError } from 'zod';

// Load environment variables
const env = loadEnv();

// Create Fastify instance
const fastify = Fastify({
  // Trust X-Forwarded-For from the reverse proxy (nginx/Caddy). Without this
  // every request appears to come from the proxy IP, collapsing rate limits
  // and login lockouts into a single shared bucket for all users.
  trustProxy: true,
  logger: {
    level: 'info',
    transport: env.NODE_ENV === 'development' ? {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss' },
    } : undefined,
  },
});

// Preserve the raw JSON bytes for Swipe webhook signature verification.
// Every other JSON route still receives the parsed object.
fastify.removeContentTypeParser('application/json');
fastify.addContentTypeParser('application/json', { parseAs: 'buffer' }, (request, body, done) => {
  (request as any).rawBody = body;
  try {
    done(null, body.length ? JSON.parse(body.toString('utf8')) : {});
  } catch (err) {
    done(err as Error);
  }
});

// Register plugins
async function bootstrap() {
  // Security headers
  await fastify.register(helmet, {
    // CSP mirrors the <meta> tag in the static HTML pages. The app uses
    // inline scripts/styles and the Tailwind runtime, so 'unsafe-inline' is
    // required; everything else is still restricted to self + fonts/S3.
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https:', 'wss:'],
        mediaSrc: ["'self'", 'data:', 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        frameSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        // Never force HTTPS on the local Vite/dev server.
        upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  // CORS
  await fastify.register(cors, {
    origin: env.NODE_ENV === 'development' ? true : [env.FRONTEND_URL],
    credentials: true,
  });

  // Rate limiting — share the budget across instances via Redis when available.
  const redis = await connectRedis();
  if (redis) {
    fastify.log.info('[RateLimit] Using Redis store');
  } else {
    fastify.log.info('[RateLimit] Redis unavailable — using in-memory store');
  }

  await fastify.register(rateLimit, {
    // Per-IP budget shared by every terminal in a venue (they usually sit
    // behind one public IP). Keep it generous; auth routes set stricter
    // per-route limits below.
    max: 600,
    timeWindow: '1 minute',
    ...(redis ? { redis, nameSpace: 'boliflow-rl:' } : {}),
    skipOnError: true,
    // Stricter limits for auth routes
    keyGenerator: (request) => {
      return request.ip;
    },
  });

  // Multipart file uploads
  await fastify.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB
      files: 1,
    },
  });

  // Core plugins
  await fastify.register(prismaPlugin);
  await fastify.register(authPlugin);
  await fastify.register(permissionsPlugin);

  // Auto-provision Super Admin from .env if configured
  if (env.SUPER_ADMIN_EMAIL && env.SUPER_ADMIN_PASSWORD) {
    try {
      const bcrypt = await import('bcryptjs');
      const platformTenant = await fastify.prisma.tenant.upsert({
        where: { slug: 'platform' },
        update: {},
        create: {
          name: 'BoliFlow Platform',
          slug: 'platform',
          plan: 'ENTERPRISE',
          status: 'ACTIVE',
        },
      });

      const hashedPassword = await bcrypt.default.hash(env.SUPER_ADMIN_PASSWORD, 12);
      await fastify.prisma.user.upsert({
        where: { email: env.SUPER_ADMIN_EMAIL },
        update: {
          // Do NOT overwrite the password on every boot. Re-hashing the env
          // value here would silently revert any password changed in the UI
          // after the next restart.
          role: 'SUPER_ADMIN',
          name: env.SUPER_ADMIN_NAME,
        },
        create: {
          tenantId: platformTenant.id,
          name: env.SUPER_ADMIN_NAME,
          email: env.SUPER_ADMIN_EMAIL,
          password: hashedPassword,
          role: 'SUPER_ADMIN',
        },
      });
      fastify.log.info(`👑 SaaS Super Admin provisioned from .env: ${env.SUPER_ADMIN_EMAIL}`);
    } catch (err: any) {
      fastify.log.warn(`[Auth] Super admin provisioning note: ${err.message}`);
    }
  }

  // Email service
  emailService.setFastify(fastify);
  if (env.MAILGUN_API_KEY && env.MAILGUN_DOMAIN) {
    emailService.initSystemProvider({
      mailgunApiKey: env.MAILGUN_API_KEY,
      mailgunDomain: env.MAILGUN_DOMAIN,
      defaultFromName: env.MAILGUN_FROM_NAME,
      defaultFromEmail: env.MAILGUN_FROM_EMAIL,
    });
  } else {
    console.log('[Email] Mailgun not configured — system emails will be logged to console');
  }

  // Middleware
  await fastify.register(tenantMiddleware);
  await fastify.register(auditMiddleware);

  // Normalize validation failures (zod .parse throws) to HTTP 400 instead of 500
  fastify.setErrorHandler((err, request, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: 'Validation failed',
        message: err.errors[0]?.message || 'Invalid request body',
        issues: err.errors.map(e => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      });
    }
    if (err.statusCode && err.statusCode !== 500) {
      return reply.status(err.statusCode).send({ error: err.message });
    }
    fastify.log.error(err);
    reply.status(500).send({ error: 'Internal server error' });
  });

  // Health check — verifies the database so orchestrators don't report a
  // process as healthy while it cannot serve traffic.
  fastify.get('/api/health', async (request, reply) => {
    try {
      await fastify.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'ok', timestamp: new Date().toISOString() };
    } catch (err: any) {
      fastify.log.error({ err }, 'Health check: database unreachable');
      return reply.status(503).send({
        status: 'degraded',
        db: 'down',
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Register routes
  await fastify.register(authRoutes, { prefix: '/api/auth' });
  await fastify.register(productRoutes, { prefix: '/api/products' });
  await fastify.register(categoryRoutes, { prefix: '/api/categories' });
  await fastify.register(customerRoutes, { prefix: '/api/customers' });
  await fastify.register(orderRoutes, { prefix: '/api/orders' });
  await fastify.register(shiftRoutes, { prefix: '/api/shifts' });
  await fastify.register(reportRoutes, { prefix: '/api/reports' });
  await fastify.register(onboardingRoutes, { prefix: '/api/onboarding' });
  await fastify.register(emailSettingsRoutes, { prefix: '/api/email-settings' });
  await fastify.register(adminRoutes, { prefix: '/api/admin' });
  await fastify.register(uploadRoutes, { prefix: '/api/uploads' });
  await fastify.register(tenantRoutes, { prefix: '/api/tenants' });
  await fastify.register(userRoutes, { prefix: '/api/users' });
  await fastify.register(accessRequestRoutes, { prefix: '/api/access-requests' });
  await fastify.register(accessRequestAdminRoutes, { prefix: '/api/admin/access-requests' });
  await fastify.register(upgradeRequestRoutes, { prefix: '/api/upgrade-requests' });
  await fastify.register(upgradeRequestAdminRoutes, { prefix: '/api/admin/upgrade-requests' });
  await fastify.register(outletRoutes, { prefix: '/api/outlets' });
  await fastify.register(platformAssetRoutes, { prefix: '/api/platform-assets' });
  await fastify.register(expenseRoutes, { prefix: '/api/expenses' });
  await fastify.register(timeclockRoutes, { prefix: '/api/timeclock' });
  await fastify.register(supplierRoutes, { prefix: '/api/suppliers' });
  await fastify.register(purchaseOrderRoutes, { prefix: '/api/purchase-orders' });
  await fastify.register(stockTransferRoutes, { prefix: '/api/stock-transfers' });
  await fastify.register(giftCardRoutes, { prefix: '/api/gift-cards' });
  await fastify.register(reservationRoutes, { prefix: '/api/reservations' });
  await fastify.register(eventRoutes, { prefix: '/api/events' });
  await fastify.register(landingPublicRoutes, { prefix: '/api/public/landing' });
  await fastify.register(landingAdminRoutes, { prefix: '/api/admin/landing' });
  await fastify.register(billingRoutes, { prefix: '/api/billing' });
  await fastify.register(billingAdminRoutes, { prefix: '/api/admin/swipe' });

  // Ensure the object-storage bucket is reachable, but never block startup on
  // it — a slow/unavailable S3 endpoint must not keep the API from booting.
  await Promise.race([
    ensureBucket(),
    new Promise<void>((resolve) => setTimeout(resolve, 5000)),
  ]);

  // Start server
  try {
    await fastify.listen({ port: env.PORT, host: env.HOST });
    fastify.log.info(`🚀 BoliFlow API running on http://${env.HOST}:${env.PORT}`);
    startScheduler(fastify.prisma);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    fastify.log.info(`Received ${signal}, shutting down gracefully`);
    await fastify.close();
    await closeRedis();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  fastify.log.error(err, 'Fatal error during startup');
  process.exit(1);
});
