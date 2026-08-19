// BoliFlow Core — Tenant Module (Stub)
// Multi-tenant context. Will connect to Supabase + RLS in Phase 2.

import { Persistence, STORAGE_KEYS } from './persistence.js';
import { bus, EVENTS } from './events.js';

const tenantPersistence = new Persistence('tenant_v1');

class TenantManager {
  constructor() {
    this.currentTenant = tenantPersistence.load(null);
  }

  /**
   * Get current tenant context.
   * @returns {Object} Tenant object
   */
  getCurrentTenant() {
    if (this.currentTenant) return this.currentTenant;
    // Check onboarding-stored tenant data
    try {
      const stored = JSON.parse(localStorage.getItem('boliflow_current_tenant') || 'null');
      if (stored && stored.id) return stored;
    } catch {}
    return this.getDefaultTenant();
  }

  /**
   * Switch active tenant context.
   */
  switchTenant(tenantId) {
    const tenants = this.getAllTenants();
    const tenant = tenants.find(t => t.id === tenantId);
    if (tenant) {
      this.currentTenant = tenant;
      tenantPersistence.save(tenant);
      bus.emit(EVENTS.OUTLET_CHANGED, { tenant });
    }
  }

  /**
   * Get all tenants (mock).
   */
  getAllTenants() {
    return [
      { id: 'tenant-1', name: 'BoliFlow Cafe & Takeout', plan: 'Free BoliFlow Plan', status: 'ACTIVE' },
      { id: 'tenant-2', name: 'Urban Bean Roasters', plan: 'Free BoliFlow Plan', status: 'ACTIVE' },
      { id: 'tenant-3', name: 'Artisan Bakery & Pastry', plan: 'Free BoliFlow Plan', status: 'ACTIVE' }
    ];
  }

  /**
   * Get default tenant for demo mode.
   */
  getDefaultTenant() {
    return {
      id: 'tenant-1',
      name: 'BoliFlow Cafe & Takeout',
      plan: 'Free BoliFlow Plan',
      status: 'ACTIVE'
    };
  }

  /**
   * Get tenant ID for data scoping (used with Supabase RLS).
   */
  getTenantId() {
    return this.getCurrentTenant().id;
  }
}

export const tenant = new TenantManager();
