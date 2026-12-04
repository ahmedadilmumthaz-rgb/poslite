// BoliFlow API — Products Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';

const createProductSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().uuid().optional(),
  description: z.string().optional(),
  sku: z.string().optional(),
  price: z.number().positive(),
  unit: z.string().default('1 pc'),
  image: z.string().optional(),
  isSignature: z.boolean().default(false),
  trackStock: z.boolean().default(false),
  stock: z.number().nonnegative().optional(),
  lowStockThreshold: z.number().int().nonnegative().optional(),
  modifierGroupIds: z.array(z.string()).optional(),
  prepStation: z.string().optional().default('KITCHEN'),
  variants: z.array(z.any()).optional().nullable(),
  recipe: z.array(z.any()).optional().nullable(),
  active: z.boolean().optional(),
});

const updateProductSchema = createProductSchema.partial();

export async function productRoutes(fastify: FastifyInstance) {
  // GET /api/products
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const products = await fastify.prisma.product.findMany({
      where: { tenantId: request.tenantId },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    });
    return products;
  });

  // GET /api/products/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const product = await fastify.prisma.product.findFirst({
      where: { id, tenantId: request.tenantId },
      include: { category: true },
    });

    if (!product) {
      return reply.status(404).send({ error: 'Product not found' });
    }

    return product;
  });

  // POST /api/products
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createProductSchema.parse(request.body);
    const { variants, recipe, ...rest } = body;

    const product = await fastify.prisma.product.create({
      data: {
        tenantId: request.tenantId,
        ...rest,
        ...(variants !== undefined ? { variants: variants === null ? Prisma.JsonNull : variants } : {}),
        ...(recipe !== undefined ? { recipe: recipe === null ? Prisma.JsonNull : recipe } : {}),
      } as any,
      include: { category: true },
    });

    return reply.status(201).send(product);
  });

  // PUT /api/products/:id
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateProductSchema.parse(request.body);
    const { variants, recipe, ...rest } = body;

    const product = await fastify.prisma.product.updateMany({
      where: { id, tenantId: request.tenantId },
      data: {
        ...rest,
        ...(variants !== undefined ? { variants: variants === null ? Prisma.JsonNull : variants } : {}),
        ...(recipe !== undefined ? { recipe: recipe === null ? Prisma.JsonNull : recipe } : {}),
      } as any,
    });

    if (product.count === 0) {
      return reply.status(404).send({ error: 'Product not found' });
    }

    const updated = await fastify.prisma.product.findUnique({
      where: { id },
      include: { category: true },
    });

    return updated;
  });

  // DELETE /api/products/:id
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const product = await fastify.prisma.product.deleteMany({
      where: { id, tenantId: request.tenantId },
    });

    if (product.count === 0) {
      return reply.status(404).send({ error: 'Product not found' });
    }

    return { success: true };
  });
}
