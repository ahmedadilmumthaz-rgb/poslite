// BoliFlow API — Tenant Isolation Middleware
// Sets request.tenantId when user is authenticated.
// Auth enforcement is handled by route-level preHandler hooks.

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    tenantId: string;
  }
}

export const tenantMiddleware = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('preHandler', async (request: FastifyRequest) => {
    // Skip non-API routes
    if (!request.url.startsWith('/api/')) return;
    // Skip auth and health routes
    if (request.url.startsWith('/api/auth/') || request.url === '/api/health') return;

    // Extract tenantId from JWT if present (authenticate may not have run yet)
    // The route-level authenticate hook will enforce auth; here we just set tenantId
    // from the token that Fastify JWT already parsed into request.user
    const user = request.user as any;
    if (user && user.tenantId) {
      request.tenantId = user.tenantId;
    }
  });
}, { name: 'tenant-middleware' });
