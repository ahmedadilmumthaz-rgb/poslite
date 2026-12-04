// BoliFlow API — Categories Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createCategorySchema = z.object({
  name: z.string().min(1),
  icon: z.string().optional(),
  badgeColor: z.string().optional(),
  sortOrder: z.number().default(0),
  active: z.boolean().optional(),
});

const updateCategorySchema = createCategorySchema.partial();

export async function categoryRoutes(fastify: FastifyInstance) {
  // GET /api/categories
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const categories = await fastify.prisma.category.findMany({
      where: { tenantId: request.tenantId },
      include: { _count: { select: { products: true } } },
      orderBy: { sortOrder: 'asc' },
    });
    return categories;
  });

  // GET /api/categories/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const category = await fastify.prisma.category.findFirst({
      where: { id, tenantId: request.tenantId },
      include: { products: true },
    });

    if (!category) {
      return reply.status(404).send({ error: 'Category not found' });
    }

    return category;
  });

  // POST /api/categories
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_categories')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createCategorySchema.parse(request.body);

    const category = await fastify.prisma.category.create({
      data: {
        tenantId: request.tenantId,
        ...body,
      },
    });

    return reply.status(201).send(category);
  });

  // PUT /api/categories/:id
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_categories')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateCategorySchema.parse(request.body);

    const category = await fastify.prisma.category.updateMany({
      where: { id, tenantId: request.tenantId },
      data: body,
    });

    if (category.count === 0) {
      return reply.status(404).send({ error: 'Category not found' });
    }

    return await fastify.prisma.category.findUnique({ where: { id } });
  });

  // DELETE /api/categories/:id
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_categories')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const category = await fastify.prisma.category.deleteMany({
      where: { id, tenantId: request.tenantId },
    });

    if (category.count === 0) {
      return reply.status(404).send({ error: 'Category not found' });
    }

    return { success: true };
  });
}
