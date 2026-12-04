// BoliFlow API — Onboarding Module
// Creates a complete tenant setup in a single transaction

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getEnv } from '../../config/env';
import { accessRequestSchema, createAccessRequest } from '../../services/access-requests';

const onboardingSchema = z.object({
  businessName: z.string().min(2, 'Business name is required'),
  businessType: z.enum(['CAFE', 'BAKERY', 'RESTAURANT', 'TAKEAWAY', 'RETAIL', 'OTHER']).default('CAFE'),
  plan: z.enum(['FREE', 'LITE', 'PRO', 'ENTERPRISE']).default('FREE'),
  owner: z.object({
    name: z.string().min(2, 'Owner name is required'),
    email: z.string().email('Valid email is required'),
    password: z.string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
  }),
  outlet: z.object({
    name: z.string().min(1, 'Outlet name is required'),
    address: z.string().optional(),
    phone: z.string().optional(),
  }),
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function onboardingRoutes(fastify: FastifyInstance) {
  const env = getEnv();
  // Temporary escape hatch for clients still running the old public JS while a
  // deploy rolls out. Default OFF: tenant creation is SUPER_ADMIN only.
  const allowPublicTenantSignup = process.env.ALLOW_PUBLIC_TENANT_SIGNUP === 'true';

  // ── POST /api/onboarding/request-access ──
  // Public signup: records an AccessRequest for SUPER_ADMIN review instead of
  // provisioning a tenant directly.
  fastify.post('/request-access', {
    config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = accessRequestSchema.parse(request.body);
    const result = await createAccessRequest(fastify.prisma, body, request.ip);

    if (!result.ok) {
      return reply.status(result.status).send({ error: result.error });
    }

    return reply.status(201).send({ id: result.id, message: 'Request received' });
  });

  // ── POST /api/onboarding/create-tenant ──
  // Tenant provisioning is a platform-admin operation.
  fastify.post('/create-tenant', {
    ...(allowPublicTenantSignup
      ? {}
      : { preHandler: [fastify.authenticate, fastify.requirePermission('manage_tenants')] }),
    config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = onboardingSchema.parse(request.body);

    // Check if email already exists
    const existingUser = await fastify.prisma.user.findUnique({
      where: { email: body.owner.email },
    });
    if (existingUser) {
      return reply.status(409).send({ error: 'Email already registered' });
    }

    // Generate unique slug
    const baseSlug = slugify(body.businessName);
    let slug = baseSlug;
    let suffix = 1;
    // Slug is globally unique, so archived tenants still reserve theirs.
    while (await fastify.prisma.tenant.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const hashedPassword = await bcrypt.hash(body.owner.password, 12);
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + 30);

    // Create everything in a single transaction
    const result = await fastify.prisma.$transaction(async (tx) => {
      // 1. Create tenant
      const tenant = await tx.tenant.create({
        data: {
          name: body.businessName,
          slug,
          status: 'ACTIVE',
          plan: body.plan,
        },
      });

      // 2. Create owner user
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: body.owner.name,
          email: body.owner.email,
          password: hashedPassword,
          role: 'OWNER',
        },
      });

      // 3. Create outlet
      const outletCode = slug.substring(0, 8).toUpperCase();
      const outlet = await tx.outlet.create({
        data: {
          tenantId: tenant.id,
          name: body.outlet.name,
          code: outletCode,
          address: body.outlet.address || null,
          phone: body.outlet.phone || null,
        },
      });

      // 4. Create settings
      await tx.setting.create({
        data: {
          tenantId: tenant.id,
          key: 'general',
          value: {
            shopName: body.businessName,
            businessType: body.businessType,
            currency: 'MVR',
            taxRate: 0,
            taxLabel: 'GST',
            tinNumber: '',
            taxEnabled: true,
            serviceChargeEnabled: false,
            serviceChargeRate: 0,
            receiptFooter: 'Thank you for your purchase!',
            activeOutletId: outlet.id,
            counterStatus: 'OPEN',
            counterName: body.outlet.name,
          },
        },
      });

      // 5. Create subscription
      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          plan: body.plan,
          status: body.plan === 'FREE' ? 'TRIAL' : 'ACTIVE',
          trialEndsAt: body.plan === 'FREE' ? trialEndsAt : null,
        },
      });

      // 6. Create default categories
      const defaultCategories = [
        { name: 'Food', icon: 'utensils', badgeColor: 'bg-orange-100 text-orange-800', sortOrder: 0 },
        { name: 'Drinks', icon: 'coffee', badgeColor: 'bg-blue-100 text-blue-800', sortOrder: 1 },
        { name: 'Desserts', icon: 'cake', badgeColor: 'bg-pink-100 text-pink-800', sortOrder: 2 },
      ];

      const categories = await Promise.all(
        defaultCategories.map(cat =>
          tx.category.create({
            data: { tenantId: tenant.id, ...cat },
          })
        )
      );

      // 7. Create default products (lightweight starter pack)
      const categoryMap = Object.fromEntries(categories.map(c => [c.name, c.id]));

      const defaultProducts = [
        { name: 'Coffee', categoryId: categoryMap['Drinks'], price: 3.50, sku: 'DRK-001', modifierGroupIds: ['group-milk', 'group-syrup', 'group-shots', 'group-prep'] },
        { name: 'Tea', categoryId: categoryMap['Drinks'], price: 2.50, sku: 'DRK-002' },
        { name: 'Water', categoryId: categoryMap['Drinks'], price: 1.00, sku: 'DRK-003' },
        { name: 'Sandwich', categoryId: categoryMap['Food'], price: 5.00, sku: 'FOD-001' },
        { name: 'Cake Slice', categoryId: categoryMap['Desserts'], price: 4.50, sku: 'DST-001' },
      ];

      await Promise.all(
        defaultProducts.map(prod =>
          tx.product.create({
            data: { tenantId: tenant.id, ...prod },
          })
        )
      );

      return { tenant, user, outlet };
    });

    // Issue JWT tokens
    const token = fastify.jwt.sign({
      id: result.user.id,
      tenantId: result.tenant.id,
      email: result.user.email,
      role: result.user.role,
      purpose: 'access',
    });

    const refreshToken = fastify.jwt.sign(
      { id: result.user.id, tenantId: result.tenant.id, purpose: 'refresh' },
      { expiresIn: '30d', key: env.REFRESH_TOKEN_SECRET }
    );

    return reply.status(201).send({
      accessToken: token,
      refreshToken,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: result.user.role,
      },
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug,
        plan: result.tenant.plan,
        status: result.tenant.status,
      },
      outlet: {
        id: result.outlet.id,
        name: result.outlet.name,
      },
    });
  });
}
