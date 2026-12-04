// BoliFlow API — Role-Based Permissions Plugin

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

type Permission =
  | 'manage_products'
  | 'manage_categories'
  | 'manage_customers'
  | 'manage_orders'
  | 'process_payments'
  | 'refund_orders'
  | 'view_reports'
  | 'manage_shifts'
  | 'manage_users'
  | 'manage_tenants'
  | 'manage_settings'
  | 'manage_expenses';

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  SUPER_ADMIN: [
    'manage_tenants', 'manage_users', 'manage_products', 'manage_categories',
    'manage_customers', 'manage_orders', 'process_payments', 'refund_orders',
    'view_reports', 'manage_shifts', 'manage_settings', 'manage_expenses',
  ],
  OWNER: [
    'manage_users', 'manage_products', 'manage_categories', 'manage_customers',
    'manage_orders', 'process_payments', 'refund_orders', 'view_reports',
    'manage_shifts', 'manage_settings', 'manage_expenses',
  ],
  MANAGER: [
    'manage_users', 'manage_settings', 'manage_products', 'manage_categories', 'manage_customers', 'manage_orders',
    'process_payments', 'refund_orders', 'view_reports', 'manage_shifts', 'manage_expenses',
  ],
  CASHIER: ['manage_customers', 'manage_orders', 'process_payments'],
  KITCHEN: ['manage_orders'],
};

declare module 'fastify' {
  interface FastifyInstance {
    requirePermission: (permission: Permission) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const permissionsPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.decorate('requirePermission', (permission: Permission) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({ error: 'Unauthorized' });
      }

      const userPermissions = ROLE_PERMISSIONS[user.role] || [];
      if (!userPermissions.includes(permission)) {
        return reply.status(403).send({
          error: 'Forbidden',
          message: `Missing permission: ${permission}`,
        });
      }
    };
  });
}, { name: 'permissions-plugin' });
