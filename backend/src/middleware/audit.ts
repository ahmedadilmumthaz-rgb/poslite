// BoliFlow API — Audit Log Middleware

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export const auditMiddleware = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method;
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return;
    if (request.url.startsWith('/api/auth/') || request.url === '/api/health') return;

    try {
      const user = request.user;
      if (!user) return;

      const urlParts = request.url.split('/').filter(Boolean);
      const entity = urlParts[1] || 'unknown';
      let action = method;
      if (method === 'POST') action = 'CREATE';
      else if (method === 'PUT' || method === 'PATCH') action = 'UPDATE';
      else if (method === 'DELETE') action = 'DELETE';

      const entityId = urlParts[2] || null;

      await request.server.prisma.auditLog.create({
        data: {
          tenantId: user.tenantId,
          userId: user.id,
          action,
          entity,
          entityId,
          newData: request.body ? JSON.stringify(request.body) : undefined,
          ipAddress: request.ip,
        },
      });
    } catch (error) {
      console.error('Audit log error:', error);
    }
  });
}, { name: 'audit-middleware' });
