// BoliFlow POS — Sync Engine
// Background worker that syncs queued actions to the API

import { offlineDB } from './offline-db.js';
import { api } from './api-client.js';
import { bus, EVENTS } from '../src/core/events.js';

class SyncEngine {
  constructor() {
    this.isSyncing = false;
    this.intervalId = null;
    this.isOnline = navigator.onLine;

    window.addEventListener('online', () => {
      this.isOnline = true;
      bus.emit(EVENTS.SYNC_STARTED);
      this.syncNow();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
    });
  }

  start() {
    if (this.intervalId) return;
    this.syncNow();
    this.intervalId = setInterval(() => this.syncNow(), 15000);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  async syncNow() {
    if (this.isSyncing || !this.isOnline || !api.getToken()) return;
    this.isSyncing = true;

    try {
      const pending = await offlineDB.getPendingActions();
      if (pending.length === 0) {
        this.isSyncing = false;
        return;
      }

      let synced = 0;
      let failed = 0;

      for (const action of pending) {
        try {
          await this.execute(action);
          await offlineDB.markSynced(action.id);
          synced++;
        } catch (err) {
          console.warn(`[Sync] Failed: ${action.type}`, err.message);
          action.retryCount = (action.retryCount || 0) + 1;
          action.lastError = err.message;
          if (action.retryCount >= 3 || err.message.includes('404') || err.message.includes('SESSION_EXPIRED') || err.message.includes('validation')) {
            await offlineDB.removeAction(action.id);
            console.warn(`[Sync] Dropped unresolvable item after retries: ${action.type} (${action.id})`);
          } else {
            await offlineDB.put('syncQueue', action);
          }
          failed++;
        }
      }

      if (synced > 0) {
        bus.emit(EVENTS.SYNC_COMPLETED, { synced, failed });
        console.log(`[Sync] Synced ${synced} actions, ${failed} failed`);
      }
    } catch (err) {
      console.error('[Sync] Engine error:', err);
    } finally {
      this.isSyncing = false;
    }
  }

  async execute(action) {
    const { type, payload } = action;

    switch (type) {
      case 'CREATE_PRODUCT':
        return api.createProduct(payload);
      case 'UPDATE_PRODUCT':
        return api.updateProduct(payload.id, payload);
      case 'DELETE_PRODUCT':
        return api.deleteProduct(payload.id);
      case 'CREATE_CUSTOMER':
        return api.createCustomer(payload);
      case 'CREATE_CATEGORY':
        return api.createCategory(payload);
      case 'UPDATE_CATEGORY':
        return api.updateCategory(payload.id, payload);
      case 'DELETE_CATEGORY':
        return api.deleteCategory(payload.id);
      case 'CREATE_ORDER': {
        const cleanPayload = { ...payload };
        // Normalize modifiers string to array if old stringified payload exists in queue
        if (Array.isArray(cleanPayload.items)) {
          cleanPayload.items = cleanPayload.items.map(i => {
            let mods = i.modifiers;
            if (typeof mods === 'string') {
              try { mods = JSON.parse(mods); } catch { mods = []; }
            }
            return {
              ...i,
              modifiers: Array.isArray(mods) ? mods : [],
              price: Math.max(0, parseFloat(i.price) || 0),
              quantity: Math.max(1, parseInt(i.quantity || i.qty) || 1),
            };
          });
        }
        if (Array.isArray(cleanPayload.payments)) {
          cleanPayload.payments = cleanPayload.payments.map(p => ({
            ...p,
            method: (p.method === 'QR' ? 'QR_PAY' : String(p.method || 'CASH')).toUpperCase(),
            amount: Math.max(0, parseFloat(p.amount) || 0)
          }));
        }
        return api.createOrder(cleanPayload);
      }
      case 'UPDATE_ORDER_STATUS':
        return api.updateOrderStatus(payload.id, payload.status);
      default:
        console.warn(`[Sync] Unknown action type: ${type}`);
    }
  }

  getStatus() {
    return {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
    };
  }
}

export const syncEngine = new SyncEngine();
