// BoliFlow POS — Sync Engine & Diagnostics Center
// Background worker that syncs queued actions to the API with latency monitoring and health diagnostics

import { offlineDB } from './offline-db.js';
import { api } from './api-client.js';
import { bus, EVENTS } from '../src/core/events.js';
import { store } from './store.js';
import { playRushAlertChime } from './utils/scanner.js';

class SyncEngine {
  constructor() {
    this.isSyncing = false;
    this.intervalId = null;
    this.isOnline = navigator.onLine;
    this.lastSyncedAt = null;
    this.lastPingMs = null;
    this.eventSource = null;
    this.isRealtimeConnected = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;

    window.addEventListener('online', () => {
      this.isOnline = true;
      bus.emit(EVENTS.SYNC_STARTED);
      this.syncNow();
      this.initRealtimeStream();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.closeRealtimeStream();
    });
  }

  start() {
    if (this.intervalId) return;
    this.syncNow();
    this.intervalId = setInterval(() => this.syncNow(), 15000);
    this.initRealtimeStream();
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.closeRealtimeStream();
  }

  /**
   * Initializes SSE stream for sub-100ms push sync across all tenant terminals
   */
  initRealtimeStream() {
    if (this.eventSource || !this.isOnline) return;
    const token = api.getToken();
    if (!token) return;

    try {
      const streamUrl = `/api/events/stream?token=${encodeURIComponent(token)}`;
      this.eventSource = new EventSource(streamUrl);

      this.eventSource.onopen = () => {
        this.isRealtimeConnected = true;
        this.reconnectAttempts = 0;
        bus.emit('REALTIME_STATUS', { connected: true });
        console.log('🟢 [SSE] Real-time multi-terminal stream connected');
      };

      this.eventSource.addEventListener('connected', (e) => {
        try {
          const info = JSON.parse(e.data);
          console.log(`⚡ [SSE] Terminal handshake verified (${info.clientId})`);
        } catch {}
      });

      this.eventSource.addEventListener('ORDER_CREATED', (e) => {
        try {
          const order = JSON.parse(e.data);
          this.handleRemoteOrderCreated(order);
        } catch (err) {
          console.warn('[SSE] Parse error for ORDER_CREATED:', err);
        }
      });

      this.eventSource.addEventListener('ORDER_STATUS_CHANGED', (e) => {
        try {
          const data = JSON.parse(e.data);
          this.handleRemoteOrderStatusChanged(data);
        } catch (err) {
          console.warn('[SSE] Parse error for ORDER_STATUS_CHANGED:', err);
        }
      });

      this.eventSource.addEventListener('ORDER_DELIVERY_CHANGED', (e) => {
        try {
          const order = JSON.parse(e.data);
          this.handleRemoteOrderDeliveryChanged(order);
        } catch (err) {
          console.warn('[SSE] Parse error for ORDER_DELIVERY_CHANGED:', err);
        }
      });

      this.eventSource.addEventListener('RESERVATION_UPDATED', (e) => {
        try {
          const res = JSON.parse(e.data);
          this.handleRemoteReservationUpdated(res);
        } catch (err) {
          console.warn('[SSE] Parse error for RESERVATION_UPDATED:', err);
        }
      });

      this.eventSource.onerror = () => {
        this.closeRealtimeStream();
        this.scheduleRealtimeReconnect();
      };
    } catch (err) {
      console.warn('[SSE] Could not establish EventSource stream:', err);
      this.scheduleRealtimeReconnect();
    }
  }

  closeRealtimeStream() {
    if (this.eventSource) {
      try { this.eventSource.close(); } catch {}
      this.eventSource = null;
    }
    if (this.isRealtimeConnected) {
      this.isRealtimeConnected = false;
      bus.emit('REALTIME_STATUS', { connected: false });
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  scheduleRealtimeReconnect() {
    if (this.reconnectTimer || !this.isOnline || !api.getToken()) return;
    const delay = Math.min(30000, 2000 * Math.pow(1.5, this.reconnectAttempts++));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.initRealtimeStream();
    }, delay);
  }

  handleRemoteOrderCreated(remoteOrder) {
    if (!remoteOrder || !remoteOrder.id) return;
    const existing = store.orders.find(o => o.id === remoteOrder.id || o.orderNo === remoteOrder.orderNo);
    if (!existing) {
      store.orders.unshift(remoteOrder);
      store.lsSave('bolipos_orders_v1', store.orders);
      store.notify();
      bus.emit(EVENTS.ORDER_CREATED, { orderId: remoteOrder.id, order: remoteOrder });

      // If marked as VIP / Rush order, play urgent synthesizer alert!
      if (remoteOrder.isRush) {
        playRushAlertChime();
      }
    }
  }

  handleRemoteOrderStatusChanged({ id, status, order }) {
    const target = store.orders.find(o => o.id === id || o.orderNo === id);
    if (target) {
      target.status = status;
      if (order) Object.assign(target, order);
      store.lsSave('bolipos_orders_v1', store.orders);
      store.notify();
      bus.emit('ORDER_STATUS_CHANGED', { id, status, order: target });
    }
  }

  handleRemoteOrderDeliveryChanged(remoteOrder) {
    if (!remoteOrder) return;
    const target = store.orders.find(o => o.id === remoteOrder.id || o.orderNo === remoteOrder.orderNo);
    if (target) {
      Object.assign(target, remoteOrder);
      store.lsSave('bolipos_orders_v1', store.orders);
      store.notify();
    }
  }

  handleRemoteReservationUpdated(remoteReservation) {
    if (!remoteReservation || !remoteReservation.id) return;
    if (!Array.isArray(store.reservations)) store.reservations = [];
    const idx = store.reservations.findIndex(r => r.id === remoteReservation.id);
    if (idx >= 0) {
      store.reservations[idx] = { ...store.reservations[idx], ...remoteReservation };
    } else {
      store.reservations.unshift(remoteReservation);
    }
    store.lsSave('bolipos_reservations_v1', store.reservations);
    store.notify();
    bus.emit('RESERVATION_UPDATED', remoteReservation);
  }

  async measurePing() {
    if (!this.isOnline) {
      this.lastPingMs = null;
      return null;
    }
    const start = performance.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch('/api/health', { method: 'GET', signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        this.lastPingMs = Math.round(performance.now() - start);
        return this.lastPingMs;
      }
    } catch (e) {
      // Offline or network timeout
    }
    this.lastPingMs = null;
    return null;
  }

  async getStorageEstimate() {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usageMB = Math.round((est.usage || 0) / (1024 * 1024) * 10) / 10;
        const quotaMB = Math.round((est.quota || 0) / (1024 * 1024));
        const percent = quotaMB > 0 ? Math.round((usageMB / quotaMB) * 100) : 0;
        return { usageMB, quotaMB, percent };
      } catch (e) {}
    }
    return { usageMB: 1.5, quotaMB: 1000, percent: 1 };
  }

  async syncNow() {
    if (this.isSyncing || !this.isOnline || !api.getToken()) return { synced: 0, failed: 0 };
    this.isSyncing = true;

    try {
      const pending = await offlineDB.getPendingActions();
      if (pending.length === 0) {
        this.isSyncing = false;
        this.lastSyncedAt = new Date().toISOString();
        return { synced: 0, failed: 0 };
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

      this.lastSyncedAt = new Date().toISOString();

      if (synced > 0) {
        bus.emit(EVENTS.SYNC_COMPLETED, { synced, failed });
        console.log(`[Sync] Synced ${synced} actions, ${failed} failed`);
      }

      return { synced, failed };
    } catch (err) {
      console.error('[Sync] Engine error:', err);
      return { synced: 0, failed: 0 };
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
      case 'CREATE_CUSTOMER_PAYMENT':
        return api.recordCustomerPayment(payload.customerId, {
          amount: payload.amount,
          method: payload.method,
          reference: payload.reference,
          notes: payload.notes,
          date: payload.date,
        });
      case 'CREATE_STOCK_TRANSFER':
        return api.createStockTransfer(payload);
      default:
        console.warn(`[Sync] Unknown action type: ${type}`);
    }
  }

  async getDiagnostics() {
    const pending = await offlineDB.getPendingActions();
    const ping = await this.measurePing();
    const storage = await this.getStorageEstimate();

    return {
      isOnline: this.isOnline,
      isRealtimeConnected: this.isRealtimeConnected,
      isSyncing: this.isSyncing,
      pingMs: ping,
      pendingActions: pending,
      pendingCount: pending.length,
      storage,
      lastSyncedAt: this.lastSyncedAt,
    };
  }

  getStatus() {
    return {
      isOnline: this.isOnline,
      isRealtimeConnected: this.isRealtimeConnected,
      isSyncing: this.isSyncing,
      lastSyncedAt: this.lastSyncedAt,
      lastPingMs: this.lastPingMs,
    };
  }
}

export const syncEngine = new SyncEngine();
