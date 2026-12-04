// BoliFlow API — Supplier / Vendor Management Routes
// Full CRUD for vendor directory, contact details, and supplier linkages.

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';

const createSupplierSchema = z.object({
  name: z.string().min(1, 'Name is required').max(150),
  contactPerson: z.string().max(100).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(50).optional(),
  address: z.string().max(255).optional(),
  notes: z.string().max(500).optional(),
});

const updateSupplierSchema = createSupplierSchema.partial();

export async function supplierRoutes(fastify: FastifyInstance) {
  // ── GET /api/suppliers — List suppliers ──
  fastify.get('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest) => {
    return fastify.prisma.supplier.findMany({
      where: { tenantId: request.tenantId },
      include: {
        _count: {
          select: { purchaseOrders: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  });

  // ── POST /api/suppliers — Create supplier ──
  fastify.post('/', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const data = createSupplierSchema.parse(request.body);
    const supplier = await fastify.prisma.supplier.create({
      data: {
        tenantId: request.tenantId,
        name: data.name,
        contactPerson: data.contactPerson,
        email: data.email || null,
        phone: data.phone,
        address: data.address,
        notes: data.notes,
      },
    });
    return reply.status(201).send(supplier);
  });

  // ── PUT /api/suppliers/:id — Update supplier ──
  fastify.put('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };
    const data = updateSupplierSchema.parse(request.body);

    const existing = await fastify.prisma.supplier.findFirst({
      where: { id, tenantId: request.tenantId },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'Supplier not found' });
    }

    const updated = await fastify.prisma.supplier.update({
      where: { id },
      data: {
        ...data,
        email: data.email !== undefined ? (data.email || null) : undefined,
      },
    });
    return updated;
  });

  // ── DELETE /api/suppliers/:id — Delete supplier ──
  fastify.delete('/:id', {
    preHandler: [fastify.authenticate, fastify.requirePermission('manage_products')],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as { id: string };

    const existing = await fastify.prisma.supplier.findFirst({
      where: { id, tenantId: request.tenantId },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'Supplier not found' });
    }

    await fastify.prisma.supplier.delete({
      where: { id },
    });

    return { success: true, message: 'Supplier deleted successfully' };
  });
}
