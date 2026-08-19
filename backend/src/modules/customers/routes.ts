// BoliFlow API — Customers Module

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createCustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.string().optional(),
});

const updateCustomerSchema = createCustomerSchema.partial();

export async function customerRoutes(fastify: FastifyInstance) {
  // GET /api/customers
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    const customers = await fastify.prisma.customer.findMany({
      where: { tenantId: request.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return customers;
  });

  // GET /api/customers/:id
  fastify.get('/:id', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const customer = await fastify.prisma.customer.findFirst({
      where: { id, tenantId: request.tenantId },
    });

    if (!customer) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return customer;
  });

  // POST /api/customers
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = createCustomerSchema.parse(request.body);

    const customer = await fastify.prisma.customer.create({
      data: {
        tenantId: request.tenantId,
        ...body,
      },
    });

    return reply.status(201).send(customer);
  });

  // PUT /api/customers/:id
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const body = updateCustomerSchema.parse(request.body);

    const customer = await fastify.prisma.customer.updateMany({
      where: { id, tenantId: request.tenantId },
      data: body,
    });

    if (customer.count === 0) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return await fastify.prisma.customer.findUnique({ where: { id } });
  });

  // DELETE /api/customers/:id
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_customers')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const customer = await fastify.prisma.customer.deleteMany({
      where: { id, tenantId: request.tenantId },
    });

    if (customer.count === 0) {
      return reply.status(404).send({ error: 'Customer not found' });
    }

    return { success: true };
  });
}
