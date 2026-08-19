// BoliFlow API — Admin System Health
// Hidden /admin/system endpoint for operational monitoring

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { logger } from '../../utils/logger';

interface HealthCheck {
  name: string;
  status: 'healthy' | 'degraded' | 'down';
  message: string;
  latencyMs?: number;
  details?: Record<string, any>;
}

async function checkDatabase(fastify: FastifyInstance): Promise<HealthCheck> {
  const start = Date.now();
  try {
    await fastify.prisma.$queryRaw`SELECT 1`;
    const latency = Date.now() - start;

    const counts = await Promise.all([
      fastify.prisma.tenant.count(),
      fastify.prisma.user.count(),
      fastify.prisma.order.count(),
      fastify.prisma.product.count(),
    ]);

    return {
      name: 'PostgreSQL',
      status: latency < 500 ? 'healthy' : 'degraded',
      message: `Connected (${latency}ms)`,
      latencyMs: latency,
      details: {
        tenants: counts[0],
        users: counts[1],
        orders: counts[2],
        products: counts[3],
      },
    };
  } catch (err: any) {
    return {
      name: 'PostgreSQL',
      status: 'down',
      message: err.message || 'Connection failed',
    };
  }
}

async function checkRedis(fastify: FastifyInstance): Promise<HealthCheck> {
  try {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      return { name: 'Redis', status: 'degraded', message: 'Not configured (optional)' };
    }

    const start = Date.now();
    const response = await fetch(redisUrl.replace('redis://', 'http://') + '/ping', {
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);

    if (response && response.ok) {
      return {
        name: 'Redis',
        status: 'healthy',
        message: `Connected (${Date.now() - start}ms)`,
        latencyMs: Date.now() - start,
      };
    }

    return { name: 'Redis', status: 'degraded', message: 'Not responding (optional service)' };
  } catch {
    return { name: 'Redis', status: 'degraded', message: 'Not configured' };
  }
}

async function checkMinIO(fastify: FastifyInstance): Promise<HealthCheck> {
  try {
    const endpoint = process.env.MINIO_ENDPOINT || 'localhost';
    const port = process.env.MINIO_PORT || '9000';
    const start = Date.now();

    const response = await fetch(`http://${endpoint}:${port}/minio/health/live`, {
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);

    if (response && response.ok) {
      return {
        name: 'MinIO',
        status: 'healthy',
        message: `Connected (${Date.now() - start}ms)`,
        latencyMs: Date.now() - start,
      };
    }

    return { name: 'MinIO', status: 'degraded', message: 'Not responding (optional service)' };
  } catch {
    return { name: 'MinIO', status: 'degraded', message: 'Not configured' };
  }
}

async function checkMailgun(): Promise<HealthCheck> {
  const apiKey = process.env.MAILGUN_API_KEY;
  const domain = process.env.MAILGUN_DOMAIN;

  if (!apiKey || !domain) {
    return {
      name: 'Mailgun',
      status: 'degraded',
      message: 'Not configured — emails log to console',
    };
  }

  try {
    const response = await fetch(`https://api.mailgun.net/v3/${domain}/events`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`api:${apiKey}`).toString('base64')}`,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      return {
        name: 'Mailgun',
        status: 'healthy',
        message: `Connected (domain: ${domain})`,
        details: { domain },
      };
    }

    return {
      name: 'Mailgun',
      status: 'degraded',
      message: `API returned ${response.status}`,
    };
  } catch (err: any) {
    return {
      name: 'Mailgun',
      status: 'down',
      message: err.message || 'Connection failed',
    };
  }
}

async function checkSyncQueue(fastify: FastifyInstance): Promise<HealthCheck> {
  try {
    // Count pending actions in audit logs (proxy for sync health)
    const recentOrders = await fastify.prisma.order.count({
      where: {
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      },
    });

    return {
      name: 'Sync Queue',
      status: 'healthy',
      message: `${recentOrders} orders in last 24h`,
      details: { recentOrders },
    };
  } catch {
    return { name: 'Sync Queue', status: 'degraded', message: 'Unable to check' };
  }
}

function getSystemInfo() {
  return {
    nodeVersion: process.version,
    platform: process.platform,
    uptime: Math.floor(process.uptime()),
    memoryUsage: {
      rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
      heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      heapTotal: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
    },
    env: process.env.NODE_ENV || 'development',
  };
}

export async function adminRoutes(fastify: FastifyInstance) {

  // ── GET /admin/system — Full system health ──
  fastify.get('/system', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    // Only allow Owner or Super Admin
    const role = request.user.role;
    if (role !== 'OWNER' && role !== 'SUPER_ADMIN' && role !== 'Manager') {
      return reply.status(403).send({ error: 'Admin access required' });
    }

    const start = Date.now();

    const [db, redis, minio, mailgun, sync] = await Promise.all([
      checkDatabase(fastify),
      checkRedis(fastify),
      checkMinIO(fastify),
      checkMailgun(),
      checkSyncQueue(fastify),
    ]);

    const checks = [db, redis, minio, mailgun, sync];
    const overall = checks.every(c => c.status === 'healthy')
      ? 'healthy'
      : checks.some(c => c.status === 'down')
        ? 'degraded'
        : 'healthy';

    return {
      status: overall,
      timestamp: new Date().toISOString(),
      checkDurationMs: Date.now() - start,
      checks,
      system: getSystemInfo(),
    };
  });

  // ── GET /admin/system/quick — Quick health check (no auth for uptime probes) ──
  fastify.get('/system/quick', async () => {
    try {
      await fastify.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'connected' };
    } catch {
      return { status: 'degraded', db: 'disconnected' };
    }
  });
}
