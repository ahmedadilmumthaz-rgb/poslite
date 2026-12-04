// BoliFlow API — Real-time Events Routes
// Provides Server-Sent Events (SSE) streaming for multi-terminal live sync

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { sseService } from '../../services/sse.service';

interface StreamQuery {
  token?: string;
  outletId?: string;
}

export async function eventRoutes(fastify: FastifyInstance): Promise<void> {
  // SSE Event Stream endpoint
  fastify.get('/stream', async (request: FastifyRequest<{ Querystring: StreamQuery }>, reply: FastifyReply) => {
    let token = request.query.token;

    // Fall back to Authorization header if token not in query string
    if (!token && request.headers.authorization) {
      const parts = request.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (!token) {
      reply.status(401).send({ error: 'Unauthorized', message: 'Missing authentication token for SSE stream' });
      return;
    }

    try {
      const decoded = fastify.jwt.verify<{ id: string; tenantId: string; role?: string; purpose?: string }>(token);
      if (!decoded || !decoded.tenantId) {
        reply.status(401).send({ error: 'Unauthorized', message: 'Invalid token payload' });
        return;
      }
      if (decoded.purpose && decoded.purpose !== 'access') {
        reply.status(401).send({ error: 'Unauthorized', message: 'Token is not an access token' });
        return;
      }

      // Keep response open and attach to SSE hub
      sseService.addClient(decoded.tenantId, request, reply, {
        userId: decoded.id,
        outletId: request.query.outletId,
      });
    } catch {
      reply.status(401).send({ error: 'Unauthorized', message: 'Token verification failed' });
    }
  });

  // Health and active connections stats
  fastify.get('/stats', { preHandler: [fastify.authenticate] }, async (request: FastifyRequest) => {
    const tenantId = (request as any).tenantId;
    return {
      activeConnections: sseService.getActiveClientCount(tenantId),
      totalSystemConnections: sseService.getActiveClientCount(),
      timestamp: new Date().toISOString(),
    };
  });
}
