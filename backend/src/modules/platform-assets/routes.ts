// BoliFlow API — Platform Assets Module
// Tenant-scoped custom domains & storage buckets (SUPER_ADMIN only).
// NOTE: this module stores intent only. DNS/TLS and the actual S3 bucket are
// provisioned manually — see DEPLOY.md "Tenant domains & storage buckets".

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createDomainSchema = z.object({
  domain: z.string().min(1, 'Domain is required'),
});

const createBucketSchema = z.object({
  name: z.string().min(1, 'Bucket name is required'),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PRIVATE'),
});

async function ensureTenant(fastify: FastifyInstance, id: string): Promise<boolean> {
  const tenant = await fastify.prisma.tenant.findFirst({ where: { id, deletedAt: null } });
  return !!tenant;
}

export async function platformAssetRoutes(fastify: FastifyInstance) {
  const guard = [fastify.authenticate, fastify.requirePermission('manage_tenants')];

  // ── Domains ──

  fastify.get('/:tenantId/domains', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId } = request.params as { tenantId: string };
    if (!(await ensureTenant(fastify, tenantId))) return reply.status(404).send({ error: 'Tenant not found' });

    const domains = await fastify.prisma.tenantDomain.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return domains;
  });

  fastify.post('/:tenantId/domains', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId } = request.params as { tenantId: string };
    if (!(await ensureTenant(fastify, tenantId))) return reply.status(404).send({ error: 'Tenant not found' });

    const body = createDomainSchema.parse(request.body);
    const domain = body.domain.trim().toLowerCase();

    try {
      const created = await fastify.prisma.tenantDomain.create({
        data: { tenantId, domain },
      });
      return created;
    } catch (err: any) {
      if (err.code === 'P2002') return reply.status(409).send({ error: 'This domain is already added for the tenant' });
      return reply.status(500).send({ error: err.message });
    }
  });

  fastify.delete('/:tenantId/domains/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId, id } = request.params as { tenantId: string; id: string };
    try {
      await fastify.prisma.tenantDomain.delete({ where: { id, tenantId } });
      return { success: true };
    } catch {
      return reply.status(404).send({ error: 'Domain not found' });
    }
  });

  // ── Buckets ──

  fastify.get('/:tenantId/buckets', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId } = request.params as { tenantId: string };
    if (!(await ensureTenant(fastify, tenantId))) return reply.status(404).send({ error: 'Tenant not found' });

    const buckets = await fastify.prisma.tenantBucket.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return buckets;
  });

  fastify.post('/:tenantId/buckets', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId } = request.params as { tenantId: string };
    if (!(await ensureTenant(fastify, tenantId))) return reply.status(404).send({ error: 'Tenant not found' });

    const body = createBucketSchema.parse(request.body);

    try {
      const created = await fastify.prisma.tenantBucket.create({
        data: { tenantId, name: body.name.trim(), visibility: body.visibility },
      });
      return created;
    } catch (err: any) {
      if (err.code === 'P2002') return reply.status(409).send({ error: 'This bucket name is already added for the tenant' });
      return reply.status(500).send({ error: err.message });
    }
  });

  // ── PATCH /:tenantId/buckets/:id — toggle public/private ──
  fastify.patch('/:tenantId/buckets/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId, id } = request.params as { tenantId: string; id: string };
    const body = request.body as { visibility?: 'PUBLIC' | 'PRIVATE' };

    if (!body.visibility || !['PUBLIC', 'PRIVATE'].includes(body.visibility)) {
      return reply.status(400).send({ error: 'visibility must be PUBLIC or PRIVATE' });
    }

    try {
      const updated = await fastify.prisma.tenantBucket.update({
        where: { id, tenantId },
        data: { visibility: body.visibility },
      });
      return updated;
    } catch {
      return reply.status(404).send({ error: 'Bucket not found' });
    }
  });

  fastify.delete('/:tenantId/buckets/:id', { preHandler: guard }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenantId, id } = request.params as { tenantId: string; id: string };
    try {
      await fastify.prisma.tenantBucket.delete({ where: { id, tenantId } });
      return { success: true };
    } catch {
      return reply.status(404).send({ error: 'Bucket not found' });
    }
  });
}
