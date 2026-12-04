// Tenant onboarding guardrails.
// Run with: npm run test:guards
//
// These tests exercise the auth preHandler chain only; no database is needed.

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test?schema=public';
process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
process.env.REFRESH_TOKEN_SECRET = 'abcdef0123456789abcdef0123456789';
process.env.ALLOW_PUBLIC_TENANT_SIGNUP = 'false';

import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { authPlugin } from '../src/plugins/auth';
import { permissionsPlugin } from '../src/plugins/permissions';
import { onboardingRoutes } from '../src/modules/onboarding/routes';

const payload = {
  businessName: 'Guardrail Cafe',
  plan: 'FREE',
  owner: { name: 'Test Owner', email: 'owner@example.com', password: 'Password1' },
  outlet: { name: 'Main' },
};

async function main() {
  const app = Fastify();

  await app.register(authPlugin);
  await app.register(permissionsPlugin);
  await app.register(onboardingRoutes, { prefix: '/api/onboarding' });

  // Minimal prisma stub for the public request-access route.
  app.decorate('prisma', {
    accessRequest: {
      findFirst: async () => null,
      create: async ({ data }: any) => ({ id: 'req-test-1', ...data }),
    },
    user: { findUnique: async () => null },
  } as any);

  await app.ready();

  const token = (role: string) =>
    app.jwt.sign({ id: 'user-1', tenantId: 'platform', role, purpose: 'access' });

  const createTenant = (headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/api/onboarding/create-tenant', headers, payload });

  // ── create-tenant must be SUPER_ADMIN only ──
  let res = await createTenant();
  assert.equal(res.statusCode, 401, 'create-tenant without a token must return 401');

  for (const role of ['CASHIER', 'KITCHEN', 'MANAGER', 'OWNER']) {
    res = await createTenant({ authorization: `Bearer ${token(role)}` });
    assert.equal(res.statusCode, 403, `create-tenant with ${role} must return 403`);
  }

  // ── public request-access flow still works ──
  res = await app.inject({
    method: 'POST',
    url: '/api/onboarding/request-access',
    payload: { name: 'Test Owner', email: 'owner@example.com', businessName: 'Guardrail Cafe' },
  });
  assert.equal(res.statusCode, 201, 'request-access must remain public');
  assert.equal(res.json().id, 'req-test-1');

  await app.close();
  console.log('PASS  tenant guardrails (401/403 + public request-access)');
}

main().catch((err) => {
  console.error('FAIL  tenant guardrails');
  console.error(err);
  process.exit(1);
});
