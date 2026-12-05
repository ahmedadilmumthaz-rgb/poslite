// BoliFlow API — Landing page content routes
// Public read for the landing page; SUPER_ADMIN write from tenant management.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  getLandingContent,
  saveLandingContent,
  landingContentSchema,
} from '../../services/landing-content';

export async function landingPublicRoutes(fastify: FastifyInstance) {
  fastify.get('/', {
    config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
  }, async () => getLandingContent(fastify.prisma));
}

export async function landingAdminRoutes(fastify: FastifyInstance) {
  const guard = [fastify.authenticate, fastify.requirePermission('manage_tenants')];

  fastify.get('/', { preHandler: guard }, async () => getLandingContent(fastify.prisma));

  fastify.put('/', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = landingContentSchema.parse(request.body);
    const saved = await saveLandingContent(fastify.prisma, body, request.user.id);
    return reply.send(saved);
  });
}
