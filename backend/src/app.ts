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
import { outletRoutes } from './modules/outlets/routes';
import { emailService } from './services/email';
import { ensureBucket } from './services/minio';
import { startScheduler } from './services/scheduler';

// Load environment variables
const env = loadEnv();

// Create Fastify instance
const fastify = Fastify({
  logger: {
    level: env.NODE_ENV === 'development' ? 'info' : 'info',
    transport: env.NODE_ENV === 'development' ? {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'HH:MM:ss' },
    } : undefined,
  },
});

// Register plugins
async function bootstrap() {
  // Security headers
  await fastify.register(helmet, {
    contentSecurityPolicy: false, // disabled — Tailwind CDN + inline styles need it
    crossOriginEmbedderPolicy: false,
  });

  // CORS
  await fastify.register(cors, {
    origin: env.NODE_ENV === 'development' ? true : [env.FRONTEND_URL],
    credentials: true,
  });

  // Rate limiting
  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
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
          password: hashedPassword,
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

  // Health check
  fastify.get('/api/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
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
  await fastify.register(outletRoutes, { prefix: '/api/outlets' });

  // Ensure MinIO bucket exists
  await ensureBucket();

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
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
