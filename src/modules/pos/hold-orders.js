// BoliFlow POS — Hold Orders Module
// Allows cashiers to temporarily hold/park orders and recall them later.

import { Persistence, STORAGE_KEYS } from '../../core/persistence.js';
import { bus, EVENTS } from '../../core/events.js';

const heldOrdersPersistence = new Persistence(STORAGE_KEYS.HELD_ORDERS);

class HoldOrdersManager {
  constructor() {
    this.heldOrders = heldOrdersPersistence.load([]);
  }

  /**
   * Hold the current cart. Saves it with a reference label.
   * @param {Object} cart - Current cart state
   * @param {string} label - Human-readable label (e.g. "Table 3", "Walk-in #5")
   * @returns {Object} The held order record
   */
  holdOrder(cart, label = '') {
    const heldOrder = {
      id: `H-${Date.now().toString(36).toUpperCase()}`,
      heldId: `H-${Date.now().toString(36).toUpperCase()}`,
      label: label || this.generateLabel(cart),
      items: [...cart.items],
      orderType: cart.orderType,
      tableId: cart.tableId || null,
      tableName: cart.tableName || null,
      total: cart.items.reduce((sum, it) => sum + (it.price * (it.qty || 1)), 0),
      customerId: cart.customerId,
      customerPhone: cart.customerPhone,
      discountType: cart.discountType,
      discountValue: cart.discountValue,
      paymentMethod: cart.paymentMethod,
      heldAt: new Date().toISOString()
    };

    this.heldOrders.unshift(heldOrder);
    this.save();
    bus.emit(EVENTS.CART_CLEARED, { held: true });
    return heldOrder;
  }

  /**
   * Move / transfer a held order tab from one table to another.
   * @param {string} heldOrderId
   * @param {string} newTableId
   * @param {string} newTableName
   * @returns {Object|null}
   */
  moveTable(heldOrderId, newTableId, newTableName) {
    const held = this.heldOrders.find(h => h.id === heldOrderId || h.heldId === heldOrderId);
    if (!held) return null;

    held.tableId = newTableId;
    held.tableName = newTableName;
    held.label = newTableName;
    this.save();
    bus.emit(EVENTS.CART_UPDATED, { movedTable: true, held });
    return held;
  }

  /**
   * Merge two held orders into one combined check.
   * Items from sourceHeldId are moved into targetHeldId, and sourceHeldId is removed.
   * @param {string} sourceHeldId
   * @param {string} targetHeldId
   * @returns {Object|null} Merged held order
   */
  mergeTables(sourceHeldId, targetHeldId) {
    const sIndex = this.heldOrders.findIndex(h => h.id === sourceHeldId || h.heldId === sourceHeldId);
    const tIndex = this.heldOrders.findIndex(h => h.id === targetHeldId || h.heldId === targetHeldId);
    if (sIndex === -1 || tIndex === -1 || sIndex === tIndex) return null;

    const source = this.heldOrders[sIndex];
    const target = this.heldOrders[tIndex];

    // Combine items
    (source.items || []).forEach(sItem => {
      const existing = (target.items || []).find(tItem => 
        tItem.id === sItem.id && 
        tItem.variantId === sItem.variantId &&
        JSON.stringify(tItem.selectedModifiers || []) === JSON.stringify(sItem.selectedModifiers || [])
      );
      if (existing) {
        existing.qty = (existing.qty || 1) + (sItem.qty || 1);
      } else {
        target.items.push({ ...sItem });
      }
    });

    if (source.notes) {
      target.notes = target.notes ? `${target.notes} | ${source.notes}` : source.notes;
    }

    target.total = target.items.reduce((sum, it) => sum + (it.price * (it.qty || 1)), 0);

    this.heldOrders.splice(sIndex, 1);
    this.save();
    bus.emit(EVENTS.CART_UPDATED, { mergedTables: true, target });
    return target;
  }

  /**
   * Recall a held order back into the active cart.
   * @param {string} heldOrderId
   * @returns {Object|null} The held order data (or null if not found)
   */
  recallOrder(heldOrderId) {
    const index = this.heldOrders.findIndex(h => h.id === heldOrderId);
    if (index === -1) return null;

    const heldOrder = this.heldOrders[index];
    this.heldOrders.splice(index, 1);
    this.save();
    bus.emit(EVENTS.ORDER_CREATED, { recalled: true, order: heldOrder });
    return heldOrder;
  }

  /**
   * Delete a held order without recalling it.
   */
  deleteHeldOrder(heldOrderId) {
    this.heldOrders = this.heldOrders.filter(h => h.id !== heldOrderId);
    this.save();
  }

  /**
   * Get all held orders.
   */
  getHeldOrders() {
    return [...this.heldOrders];
  }

  /**
   * Get count of held orders.
   */
  getCount() {
    return this.heldOrders.length;
  }

  generateLabel(cart) {
    const itemCount = cart.items.reduce((sum, i) => sum + i.qty, 0);
    const typeLabel = {
      TAKEOUT: 'Takeaway',
      DINE_IN: 'Table',
      DELIVERY: 'Delivery'
    }[cart.orderType] || 'Order';
    return `${typeLabel} #${Date.now().toString().slice(-3)}`;
  }

  save() {
    heldOrdersPersistence.save(this.heldOrders);
  }
}

export const holdOrders = new HoldOrdersManager();

/**
 * Renders the Hold Orders panel (sidebar drawer).
 * @param {Object} opts
 * @param {Function} opts.onRecall - Callback when order is recalled
 * @param {Function} opts.onDelete - Callback when order is deleted
 * @returns {string} HTML string
 */
export function BoliHoldOrdersPanel({ onRecall = null, onDelete = null }) {
  const held = holdOrders.getHeldOrders();

  if (held.length === 0) {
    return `
      <div class="p-6 text-center">
        <div class="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto text-xl mb-2">📋</div>
        <p class="font-bold text-slate-700 text-sm">No held orders</p>
        <p class="text-xs text-slate-400 mt-1">Hold an order to park it temporarily</p>
      </div>
    `;
  }

  const ordersHtml = held.map(order => {
    const itemCount = order.items.reduce((sum, i) => sum + i.qty, 0);
    const elapsed = getElapsed(order.heldAt);
    return `
      <div class="bg-white rounded-2xl border border-slate-200 p-4 hover:shadow-md transition">
        <div class="flex items-center justify-between mb-2">
          <div>
            <span class="font-extrabold text-slate-900 text-sm">${order.id}</span>
            <span class="text-xs text-slate-400 ml-2">${elapsed}</span>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
            ${order.orderType || 'TAKEOUT'}
          </span>
        </div>
        <p class="text-xs text-slate-500 font-semibold mb-1">${order.label}</p>
        <p class="text-[11px] text-slate-400">${itemCount} item(s)</p>
        <div class="flex gap-2 mt-3">
          <button 
            data-recall-held-id="${order.id}" 
            class="flex-1 h-9 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs transition"
          >
            Recall to Cart
          </button>
          <button 
            data-delete-held-id="${order.id}" 
            class="h-9 px-3 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-500 font-bold text-xs transition"
          >
            ✕
          </button>
        </div>
      </div>
    `;
  }).join('');

  const container = `
    <div class="hold-orders-panel p-4 space-y-3">
      <div class="flex items-center justify-between mb-2">
        <h3 class="font-extrabold text-slate-900">Held Orders (${held.length})</h3>
      </div>
      ${ordersHtml}
    </div>
  `;

  if (onRecall || onDelete) {
    setTimeout(() => {
      document.querySelectorAll('[data-recall-held-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-recall-held-id');
          const order = holdOrders.recallOrder(id);
          if (order && onRecall) onRecall(order);
        });
      });
      document.querySelectorAll('[data-delete-held-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-delete-held-id');
          holdOrders.deleteHeldOrder(id);
          if (onDelete) onDelete();
        });
      });
    }, 0);
  }

  return container;
}

function getElapsed(isoStr) {
  const diffMs = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}
