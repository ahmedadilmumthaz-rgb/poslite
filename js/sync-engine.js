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
          if (action.retryCount >= 5) {
            await offlineDB.removeAction(action.id);
            console.warn(`[Sync] Dropped after 5 retries: ${action.type}`);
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
      case 'CREATE_ORDER':
        return api.createOrder(payload);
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
