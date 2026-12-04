// BoliFlow API — JWT Authentication Plugin

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import { getEnv } from '../config/env';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      id: string;
      tenantId?: string;
      email?: string;
      role?: string;
      purpose?: string;
    };
    user: {
      id: string;
      tenantId: string;
      email: string;
      role: string;
    };
  }
}

export const authPlugin = fp(async (fastify: FastifyInstance) => {
  const env = getEnv();

  await fastify.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: {
      expiresIn: env.JWT_EXPIRES_IN,
    },
  });

  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const payload = await request.jwtVerify<any>();
      // Reject non-access tokens (refresh / password-reset) and incomplete
      // payloads. A token without tenantId/role must never reach route logic:
      // Prisma drops `undefined` filters, which would leak cross-tenant data.
      if (payload.purpose && payload.purpose !== 'access') {
        throw new Error('Token is not an access token');
      }
      if (!payload.tenantId || !payload.role) {
        throw new Error('Token payload is missing tenant/role claims');
      }
      // Also set tenantId for downstream use
      (request as any).tenantId = payload.tenantId;
    } catch (err) {
      reply.status(401).send({ error: 'Unauthorized', message: 'Invalid or expired token' });
    }
  });
}, { name: 'auth-plugin' });
