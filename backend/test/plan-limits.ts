process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test?schema=public';
process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
process.env.REFRESH_TOKEN_SECRET = 'abcdef0123456789abcdef0123456789';

import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { authPlugin } from '../src/plugins/auth';
import { permissionsPlugin } from '../src/plugins/permissions';
import { outletRoutes } from '../src/modules/outlets/routes';
import { getTenantBlockReason } from '../src/services/tenant-lifecycle';

async function main() {
  // ── Trial / suspension decisions ──
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const past = new Date(Date.now() - 1000);
  assert.equal(getTenantBlockReason({ status: 'TRIALING', subscription: { status: 'TRIAL', trialEndsAt: future } }), null);
  assert.equal(getTenantBlockReason({ status: 'TRIALING', subscription: { status: 'TRIAL', trialEndsAt: past } })?.reason, 'trial_expired');
  assert.equal(getTenantBlockReason({ status: 'SUSPENDED' })?.reason, 'suspended');
  assert.equal(getTenantBlockReason({ status: 'ARCHIVED' })?.reason, 'archived');
  assert.equal(getTenantBlockReason({ status: 'ACTIVE', subscription: { status: 'EXPIRED' } })?.reason, 'expired');
  assert.equal(getTenantBlockReason({ status: 'ACTIVE', subscription: { status: 'ACTIVE', periodEndsAt: past } })?.reason, 'expired');
  assert.equal(getTenantBlockReason({ status: 'ACTIVE', subscription: { status: 'ACTIVE', periodEndsAt: future } }), null);

  // ── Outlet limits ──
  const app = Fastify();
  await app.register(authPlugin);
  await app.register(permissionsPlugin);
  await app.register(outletRoutes, { prefix: '/api/outlets' });

  let plan: 'STANDARD' | 'PRO' | 'ENTERPRISE' = 'STANDARD';
  let outletCount = 1;

  app.decorate('prisma', {
    tenant: { findFirst: async () => ({ plan }) },
    outlet: {
      count: async () => outletCount,
      create: async ({ data }: any) => ({ id: 'outlet-test', ...data }),
    },
  } as any);
  await app.ready();

  const headers = {
    authorization: `Bearer ${app.jwt.sign({ id: 'u1', tenantId: 't1', role: 'OWNER', purpose: 'access' })}`,
  };
  const createOutlet = () => app.inject({
    method: 'POST',
    url: '/api/outlets',
    headers,
    payload: { name: 'Second location', code: 'B2' },
  });

  plan = 'STANDARD';
  outletCount = 1;
  let res = await createOutlet();
  assert.equal(res.statusCode, 403, 'Standard must reject a second outlet');
  assert.equal(res.json().code, 'PLAN_LIMIT_OUTLETS');

  plan = 'PRO';
  outletCount = 2;
  res = await createOutlet();
  assert.equal(res.statusCode, 201, 'Pro allows a third outlet');

  plan = 'PRO';
  outletCount = 3;
  res = await createOutlet();
  assert.equal(res.statusCode, 403, 'Pro must reject a fourth outlet');

  plan = 'ENTERPRISE';
  outletCount = 50;
  res = await createOutlet();
  assert.equal(res.statusCode, 201, 'Enterprise is unlimited');

  await app.close();
  console.log('PASS  plan limits and trial block');
}

main().catch((err) => {
  console.error('FAIL  plan limits');
  console.error(err);
  process.exit(1);
});
