// BoliFlow Core — Permissions Module (Stub)
// Role-based access control. Will connect to Supabase RLS in Phase 2.

import { auth } from './auth.js';

const ROLE_PERMISSIONS = {
  'SUPER_ADMIN': [
    'manage_tenants',
    'manage_settings',
    'manage_products',
    'manage_categories',
    'manage_orders',
    'manage_shifts',
    'view_reports',
    'process_refunds',
    'hold_orders',
    'split_payments',
    'daily_closing',
    'manage_expenses'
  ],
  'OWNER': [
    'manage_settings',
    'manage_products',
    'manage_categories',
    'manage_orders',
    'manage_shifts',
    'view_reports',
    'process_refunds',
    'hold_orders',
    'split_payments',
    'daily_closing',
    'manage_expenses'
  ],
  'MANAGER': [
    'manage_settings',
    'manage_users',
    'manage_products',
    'manage_categories',
    'manage_orders',
    'manage_shifts',
    'view_reports',
    'process_refunds',
    'hold_orders',
    'split_payments',
    'daily_closing',
    'manage_expenses'
  ],
  'CASHIER': [
    'manage_orders',
    'hold_orders',
    'split_payments'
  ],
  'KITCHEN': [
    'manage_orders'
  ],
};

class PermissionsManager {
  /**
   * Check if current user has a specific permission.
   * @param {string} permission - Permission key
   * @returns {boolean}
   */
  can(permission) {
    const user = auth.getCurrentUser();
    if (!user) return false;
    const perms = ROLE_PERMISSIONS[user.role] || [];
    return perms.includes(permission);
  }

  /**
   * Check if current user has any of the given permissions.
   */
  canAny(permissions = []) {
    return permissions.some(p => this.can(p));
  }

  /**
   * Check if current user has all of the given permissions.
   */
  canAll(permissions = []) {
    return permissions.every(p => this.can(p));
  }

  /**
   * Get all permissions for current user.
   */
  getPermissions() {
    const user = auth.getCurrentUser();
    if (!user) return [];
    return ROLE_PERMISSIONS[user.role] || [];
  }

  /**
   * Get current user's role.
   */
  getRole() {
    const user = auth.getCurrentUser();
    return user ? user.role : 'Cashier';
  }
}

export const permissions = new PermissionsManager();
