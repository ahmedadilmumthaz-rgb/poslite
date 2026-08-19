// BoliFlow Core — Persistence Layer
// Abstraction over localStorage (Phase 1) → Supabase (Phase 4)

const STORAGE_PREFIX = 'boliflow_';

export class Persistence {
  constructor(storageKey = '') {
    this.key = `${STORAGE_PREFIX}${storageKey}`;
  }

  load(fallback = null) {
    try {
      const data = localStorage.getItem(this.key);
      return data ? JSON.parse(data) : fallback;
    } catch (e) {
      console.warn(`Failed to parse ${this.key}:`, e);
      return fallback;
    }
  }

  save(data) {
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch (e) {
      console.error(`Failed to save ${this.key}:`, e);
    }
  }

  clear() {
    localStorage.removeItem(this.key);
  }

  static clearAll() {
    Object.keys(localStorage)
      .filter(k => k.startsWith(STORAGE_PREFIX))
      .forEach(k => localStorage.removeItem(k));
  }
}

// Storage keys
export const STORAGE_KEYS = {
  PRODUCTS: 'products_v1',
  CATEGORIES: 'categories_v1',
  CUSTOMERS: 'customers_v1',
  ORDERS: 'orders_v1',
  SETTINGS: 'settings_v1',
  CLOSINGS: 'closings_v1',
  CART: 'cart_v1',
  OUTLETS: 'outlets_v1',
  TENANTS: 'tenants_v1',
  HELD_ORDERS: 'held_orders_v1',
  SHIFTS: 'shifts_v1'
};
