// BoliFlow API — Main Application Entry Point

import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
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
import { emailService } from './services/email';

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

  // Core plugins
  await fastify.register(prismaPlugin);
  await fastify.register(authPlugin);
  await fastify.register(permissionsPlugin);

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
  await fastify.register(adminRoutes, { prefix: '/admin' });

  // Start server
  try {
    await fastify.listen({ port: env.PORT, host: env.HOST });
    fastify.log.info(`🚀 BoliFlow API running on http://${env.HOST}:${env.PORT}`);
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
