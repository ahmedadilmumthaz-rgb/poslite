// BoliFlow Core — Event Bus
// Decoupled communication between modules.

export class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    const list = this.listeners.get(event);
    if (list) {
      this.listeners.set(event, list.filter(cb => cb !== callback));
    }
  }

  emit(event, data = {}) {
    const list = this.listeners.get(event);
    if (list) {
      list.forEach(cb => cb(data));
    }
  }

  once(event, callback) {
    const wrapper = (data) => {
      callback(data);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }
}

// Global event bus instance
export const bus = new EventBus();

// Event constants
export const EVENTS = {
  // Cart
  CART_UPDATED: 'cart:updated',
  CART_CLEARED: 'cart:cleared',
  ITEM_ADDED: 'cart:item-added',
  ITEM_REMOVED: 'cart:item-removed',

  // Orders
  ORDER_CREATED: 'order:created',
  ORDER_STATUS_CHANGED: 'order:status-changed',
  ORDER_COMPLETED: 'order:completed',

  // Products
  PRODUCT_ADDED: 'product:added',
  PRODUCT_UPDATED: 'product:updated',
  PRODUCT_DELETED: 'product:deleted',

  // Settings
  SETTINGS_CHANGED: 'settings:changed',
  OUTLET_CHANGED: 'outlet:changed',
  ROLE_CHANGED: 'role:changed',

  // Tenants
  TENANT_CHANGED: 'tenant:changed',

  // Shifts
  SHIFT_STARTED: 'shift:started',
  SHIFT_ENDED: 'shift:ended',

  // Navigation
  ROUTE_CHANGED: 'route:changed',

  // Sync
  SYNC_STARTED: 'sync:started',
  SYNC_COMPLETED: 'sync:completed',

  // UI
  MODAL_OPENED: 'ui:modal-opened',
  MODAL_CLOSED: 'ui:modal-closed',
  TOAST: 'ui:toast',

  // Phase 12 Enterprise Operations
  TABLE_STATE_CHANGED: 'table:state-changed',
  CARD_BATCH_SETTLED: 'card:batch-settled',
  AGGREGATOR_ORDER_RECEIVED: 'aggregator:order-received',
  KITCHEN_PAGE: 'kitchen:page',

  // Phase 14 Hospitality Kitchen Orchestration
  COURSE_FIRED: 'kitchen:course-fired'
};

