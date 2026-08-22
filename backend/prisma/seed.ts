// BoliFlow API — Database Seed Script
// Idempotent — safe to run multiple times

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ── Tenant ──
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'demo-cafe' },
    update: {},
    create: {
      name: 'BoliFlow Demo Cafe',
      slug: 'demo-cafe',
      plan: 'PRO',
      status: 'ACTIVE',
    },
  });
  console.log(`✅ Tenant: ${tenant.name}`);

  // ── Store Manager (demo tenant) ──
  const hashedPassword = await bcrypt.hash('Password1', 12);
  const user = await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: { role: 'MANAGER' },
    create: {
      tenantId: tenant.id,
      name: 'Demo Store Manager',
      email: 'admin@demo.com',
      password: hashedPassword,
      role: 'MANAGER',
    },
  });
  console.log(`✅ Store Manager: ${user.email}`);

  // ── Platform Tenant (home for the SUPER_ADMIN) ──
  const platformTenant = await prisma.tenant.upsert({
    where: { slug: 'platform' },
    update: {},
    create: {
      name: 'BoliFlow Platform',
      slug: 'platform',
      plan: 'ENTERPRISE',
      status: 'ACTIVE',
    },
  });
  console.log(`✅ Platform Tenant: ${platformTenant.name}`);

  // ── SUPER_ADMIN (tenant management user) ──
  const superAdminPassword = await bcrypt.hash('Password1', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@boliflow.com' },
    update: { role: 'SUPER_ADMIN' },
    create: {
      tenantId: platformTenant.id,
      name: 'Platform Super Admin',
      email: 'superadmin@boliflow.com',
      password: superAdminPassword,
      role: 'SUPER_ADMIN',
    },
  });
  console.log(`✅ Super Admin: ${superAdmin.email}`);

  // ── Outlet ──
  const outlet = await prisma.outlet.upsert({
    where: { code: 'STORE-001' },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Main Store',
      code: 'STORE-001',
      address: '123 Coffee Street',
      phone: '+1-555-0123',
    },
  });
  console.log(`✅ Outlet: ${outlet.name}`);

  // ── Categories ──
  const catData = [
    { name: 'Coffee', icon: '☕', badgeColor: 'bg-amber-100 text-amber-700', sortOrder: 1 },
    { name: 'Pastries', icon: '🥐', badgeColor: 'bg-orange-100 text-orange-700', sortOrder: 2 },
    { name: 'Sandwiches', icon: '🥪', badgeColor: 'bg-green-100 text-green-700', sortOrder: 3 },
    { name: 'Drinks', icon: '🍹', badgeColor: 'bg-blue-100 text-blue-700', sortOrder: 4 },
    { name: 'Desserts', icon: '🍰', badgeColor: 'bg-pink-100 text-pink-700', sortOrder: 5 },
  ];

  const categories = [];
  for (const cat of catData) {
    const existing = await prisma.category.findFirst({
      where: { tenantId: tenant.id, name: cat.name },
    });
    if (existing) {
      categories.push(existing);
    } else {
      categories.push(await prisma.category.create({
        data: { tenantId: tenant.id, ...cat },
      }));
    }
  }
  console.log(`✅ Categories: ${categories.length}`);

  // ── Products ──
  const productData = [
    { name: 'Espresso', categoryId: categories[0].id, price: 3.50, sku: 'ESP-001', unit: '1 shot', description: 'Classic espresso shot' },
    { name: 'Cappuccino', categoryId: categories[0].id, price: 4.50, sku: 'CAP-001', unit: '1 cup', description: 'Espresso with steamed milk' },
    { name: 'Latte', categoryId: categories[0].id, price: 4.80, sku: 'LAT-001', unit: '1 cup', description: 'Smooth espresso with milk' },
    { name: 'Flat White', categoryId: categories[0].id, price: 4.50, sku: 'FW-001', unit: '1 cup', description: 'Double shot with velvety milk' },
    { name: 'Americano', categoryId: categories[0].id, price: 3.80, sku: 'AME-001', unit: '1 cup', description: 'Espresso with hot water' },
    { name: 'Butter Croissant', categoryId: categories[1].id, price: 3.00, sku: 'CRO-001', unit: '1 pc', description: 'Flaky butter croissant', isSignature: true },
    { name: 'Chocolate Croissant', categoryId: categories[1].id, price: 3.50, sku: 'CC-001', unit: '1 pc', description: 'Filled with dark chocolate' },
    { name: 'Blueberry Muffin', categoryId: categories[1].id, price: 3.20, sku: 'BM-001', unit: '1 pc', description: 'Fresh blueberry muffin' },
    { name: 'Club Sandwich', categoryId: categories[2].id, price: 8.50, sku: 'CS-001', unit: '1 plate', description: 'Triple-decker with chicken' },
    { name: 'Avocado Toast', categoryId: categories[2].id, price: 7.80, sku: 'AT-001', unit: '1 plate', description: 'Sourdough with smashed avo' },
    { name: 'Iced Lemon Tea', categoryId: categories[3].id, price: 3.50, sku: 'ILT-001', unit: '1 glass', description: 'Refreshing lemon iced tea' },
    { name: 'Fresh Orange Juice', categoryId: categories[3].id, price: 4.00, sku: 'OJ-001', unit: '1 glass', description: 'Freshly squeezed orange juice' },
    { name: 'Tiramisu', categoryId: categories[4].id, price: 6.50, sku: 'TIR-001', unit: '1 slice', description: 'Classic Italian dessert' },
  ];

  const products = [];
  for (const p of productData) {
    const existing = await prisma.product.findFirst({
      where: { tenantId: tenant.id, sku: p.sku },
    });
    if (!existing) {
      products.push(await prisma.product.create({
        data: { tenantId: tenant.id, ...p },
      }));
    }
  }
  console.log(`✅ Products: ${products.length} new`);

  // ── Customers ──
  const customerData = [
    { name: 'Ahmed Ali', phone: '+960-777-1234', email: 'ahmed@example.com', loyaltyPts: 120 },
    { name: 'Sara Khan', phone: '+960-777-5678', email: 'sara@example.com', loyaltyPts: 85 },
    { name: 'John Smith', phone: '+960-777-9012', loyaltyPts: 45 },
  ];

  const customers = [];
  for (const c of customerData) {
    const existing = await prisma.customer.findFirst({
      where: { tenantId: tenant.id, phone: c.phone },
    });
    if (!existing) {
      customers.push(await prisma.customer.create({
        data: { tenantId: tenant.id, ...c },
      }));
    }
  }
  console.log(`✅ Customers: ${customers.length} new`);

  console.log('\n🌱 Seed completed!');
  console.log('─────────────────────────────');
  console.log('Super Admin (tenant management): superadmin@boliflow.com / Password1');
  console.log('Store Manager (demo tenant):     admin@demo.com / Password1');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
