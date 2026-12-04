// BoliFlow POS — Line-Item Partial Refunds & Restocking Modal
// Allows cashier to select specific items, adjust quantities, toggle inventory restock, and record reasons

import { store } from '../../../js/store.js';
import { formatCurrency, formatDate } from '../../../js/utils/formatters.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';
import { thermalHardware } from '../../../js/utils/escpos.js';

export function openRefundModal(order, onComplete = () => {}) {
  const symbol = store.settings.currencySymbol || '$';
  const orderItems = order.items || [];
  
  // Track selected items and their refund quantities
  // Map of index -> { selected: boolean, qty: number }
  const itemState = orderItems.map(item => ({
    selected: true,
    qty: Number(item.qty || item.quantity || 1),
    maxQty: Number(item.qty || item.quantity || 1),
    unitPrice: Number(item.price || 0),
  }));

  let restock = true;
  let reason = 'CUSTOMER_CHANGED_MIND';
  let notes = '';

  function calculateRefundTotal() {
    return itemState.reduce((sum, state, idx) => {
      if (state.selected && state.qty > 0) {
        return sum + (state.qty * state.unitPrice);
      }
      return sum;
    }, 0);
  }

  function renderModal() {
    const refundTotal = calculateRefundTotal();
    const selectedCount = itemState.filter(s => s.selected && s.qty > 0).length;
    const allSelected = itemState.every(s => s.selected);

    const itemsRowsHtml = orderItems.map((item, idx) => {
      const state = itemState[idx];
      const lineTotal = state.selected ? (state.qty * state.unitPrice) : 0;

      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50/60 transition ${state.selected ? 'bg-orange-50/20' : 'opacity-60'}">
          <td class="p-3 text-center">
            <input 
              type="checkbox" 
              data-item-select-idx="${idx}" 
              ${state.selected ? 'checked' : ''} 
              class="w-4 h-4 rounded text-orange-500 focus:ring-orange-500 cursor-pointer" 
            />
          </td>
          <td class="p-3">
            <div class="font-extrabold text-slate-900 text-xs">${item.name || 'Item'}</div>
            ${item.variantName ? `
              <div class="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 mt-0.5">
                🏷️ ${item.variantName}
              </div>
            ` : ''}
            ${item.modifiers && item.modifiers.length > 0 ? `
              <div class="text-[10px] text-amber-800 font-semibold mt-0.5">
                ${item.modifiers.map(m => `+ ${m.name}`).join(', ')}
              </div>
            ` : ''}
          </td>
          <td class="p-3 text-right font-semibold text-slate-700 text-xs">
            ${formatCurrency(state.unitPrice, symbol)}
          </td>
          <td class="p-3 text-center">
            <div class="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5 shadow-sm">
              <button 
                type="button"
                data-item-qty-step="-1" 
                data-idx="${idx}"
                class="w-6 h-6 rounded-lg hover:bg-slate-100 text-slate-600 font-bold text-xs flex items-center justify-center transition disabled:opacity-30 cursor-pointer"
                ${!state.selected || state.qty <= 1 ? 'disabled' : ''}
              >
                -
              </button>
              <span class="w-6 text-center font-bold text-xs text-slate-800">${state.qty}</span>
              <button 
                type="button"
                data-item-qty-step="1" 
                data-idx="${idx}"
                class="w-6 h-6 rounded-lg hover:bg-slate-100 text-slate-600 font-bold text-xs flex items-center justify-center transition disabled:opacity-30 cursor-pointer"
                ${!state.selected || state.qty >= state.maxQty ? 'disabled' : ''}
              >
                +
              </button>
            </div>
            <div class="text-[9px] text-slate-400 font-medium mt-0.5">of ${state.maxQty}</div>
          </td>
          <td class="p-3 text-right font-black text-slate-900 text-xs">
            ${formatCurrency(lineTotal, symbol)}
          </td>
        </tr>
      `;
    }).join('');

    const content = `
      <div class="space-y-4">
        <!-- Order Header Overview -->
        <div class="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
          <div>
            <div class="font-extrabold text-slate-900 text-sm">Order #${order.orderNo || order.id}</div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              <span>${formatDate(order.timestamp)}</span> • 
              <span class="font-bold text-slate-700">${order.customerName || 'Walk-in'}</span> • 
              <span class="font-bold text-orange-600">${order.paymentMethod || 'CASH'}</span>
            </div>
          </div>
          <div class="text-right">
            <span class="text-[10px] text-slate-400 font-bold uppercase block">Original Total</span>
            <span class="font-black text-slate-900 text-base">${formatCurrency(order.total, symbol)}</span>
          </div>
        </div>

        <!-- Items Table -->
        <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div class="bg-slate-100/80 px-3.5 py-2 flex items-center justify-between border-b border-slate-200 text-xs">
            <span class="font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">Select Items to Refund</span>
            <button 
              id="toggle-select-all-btn" 
              type="button" 
              class="text-orange-600 hover:text-orange-700 font-bold text-xs cursor-pointer"
            >
              ${allSelected ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div class="max-h-56 overflow-y-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-slate-50/60 text-[10px] font-extrabold uppercase text-slate-400 border-b border-slate-100">
                  <th class="p-2.5 text-center w-10">✓</th>
                  <th class="p-2.5">Item & Option</th>
                  <th class="p-2.5 text-right">Price</th>
                  <th class="p-2.5 text-center w-28">Refund Qty</th>
                  <th class="p-2.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRowsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Restock & Reason Controls -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div class="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/40 space-y-2">
            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input 
                id="refund-restock-checkbox" 
                type="checkbox" 
                ${restock ? 'checked' : ''} 
                class="mt-0.5 w-4 h-4 rounded text-orange-500 focus:ring-orange-500 cursor-pointer" 
              />
              <div>
                <span class="text-xs font-bold text-slate-800">📦 Return items to inventory stock</span>
                <span class="block text-[10px] text-slate-400 mt-0.5">Increments inventory counts for tracked products & variants.</span>
              </div>
            </label>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[11px] font-bold text-slate-700 uppercase">Refund Reason</label>
            <select id="refund-reason-select" class="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
              <option value="CUSTOMER_CHANGED_MIND" ${reason === 'CUSTOMER_CHANGED_MIND' ? 'selected' : ''}>Customer Changed Mind</option>
              <option value="DEFECTIVE_DAMAGED" ${reason === 'DEFECTIVE_DAMAGED' ? 'selected' : ''}>Defective / Damaged Item</option>
              <option value="WRONG_ORDER" ${reason === 'WRONG_ORDER' ? 'selected' : ''}>Wrong Item Prepared / Delivered</option>
              <option value="COLD_FOOD" ${reason === 'COLD_FOOD' ? 'selected' : ''}>Food Cold / Dissatisfied</option>
              <option value="OUT_OF_STOCK" ${reason === 'OUT_OF_STOCK' ? 'selected' : ''}>Item Out of Stock</option>
              <option value="OTHER" ${reason === 'OTHER' ? 'selected' : ''}>Other Reason</option>
            </select>
          </div>
        </div>

        <div>
          <input 
            id="refund-notes-input" 
            type="text" 
            value="${notes}" 
            placeholder="Optional cashier notes or customer remarks..."
            class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:border-orange-500 focus:outline-none"
          />
        </div>

        <!-- Refund Total Banner -->
        <div class="p-4 rounded-2xl bg-gradient-to-r from-red-600 to-rose-700 text-white flex items-center justify-between shadow-md">
          <div>
            <span class="text-[10px] uppercase font-bold text-red-200 tracking-wider">Total Refund Amount</span>
            <div class="text-2xl font-black">${formatCurrency(refundTotal, symbol)}</div>
            <div class="text-[10px] text-red-100 font-semibold mt-0.5">${selectedCount} line item(s) selected</div>
          </div>
          <button 
            id="confirm-refund-btn" 
            type="button" 
            class="h-11 px-5 rounded-xl bg-white hover:bg-red-50 text-red-700 font-black text-xs transition active:scale-95 shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            ${selectedCount === 0 || refundTotal <= 0 ? 'disabled' : ''}
          >
            <span>Confirm Refund</span>
            <span>➔</span>
          </button>
        </div>
      </div>
    `;

    openBoliModal({
      id: 'order-refund-modal',
      title: '↩ Line-Item Partial & Full Refund',
      content,
      size: 'lg',
    });

    attachListeners();
  }

  function attachListeners() {
    // Select all / deselect all
    document.getElementById('toggle-select-all-btn')?.addEventListener('click', () => {
      const allSelected = itemState.every(s => s.selected);
      itemState.forEach(s => { s.selected = !allSelected; });
      renderModal();
    });

    // Checkbox toggles
    document.querySelectorAll('[data-item-select-idx]').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const idx = parseInt(cb.getAttribute('data-item-select-idx'), 10);
        itemState[idx].selected = e.target.checked;
        renderModal();
      });
    });

    // Qty steppers
    document.querySelectorAll('[data-item-qty-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-idx'), 10);
        const step = parseInt(btn.getAttribute('data-item-qty-step'), 10);
        const state = itemState[idx];
        const next = Math.max(1, Math.min(state.maxQty, state.qty + step));
        if (next !== state.qty) {
          state.qty = next;
          renderModal();
        }
      });
    });

    // Restock toggle
    document.getElementById('refund-restock-checkbox')?.addEventListener('change', (e) => {
      restock = e.target.checked;
    });

    // Reason select
    document.getElementById('refund-reason-select')?.addEventListener('change', (e) => {
      reason = e.target.value;
    });

    // Notes input
    document.getElementById('refund-notes-input')?.addEventListener('input', (e) => {
      notes = e.target.value;
    });

    // Confirm Refund
    document.getElementById('confirm-refund-btn')?.addEventListener('click', async () => {
      const selectedItemsToRefund = [];
      itemState.forEach((state, idx) => {
        if (state.selected && state.qty > 0) {
          const orig = orderItems[idx];
          selectedItemsToRefund.push({
            itemId: orig.id || `item-${idx}`,
            productId: orig.productId,
            variantId: orig.variantId || null,
            variantName: orig.variantName || null,
            name: orig.name,
            quantity: state.qty,
            price: state.unitPrice,
            amount: Math.round(state.qty * state.unitPrice * 100) / 100,
          });
        }
      });

      if (selectedItemsToRefund.length === 0) {
        toast.error('Select at least one item to refund');
        return;
      }

      const totalRefund = calculateRefundTotal();
      const refundBtn = document.getElementById('confirm-refund-btn');
      if (refundBtn) {
        refundBtn.disabled = true;
        refundBtn.textContent = 'Processing...';
      }

      try {
        const combinedReason = notes ? `${reason}: ${notes}` : reason;
        await store.refundOrder(order.id, {
          reason: combinedReason,
          restock,
          items: selectedItemsToRefund,
        });

        // Kick drawer if original payment was cash or split with cash
        const isCash = order.paymentMethod === 'cash' || 
          (order.payments && order.payments.some(p => p.method === 'cash'));
        if (isCash) {
          try {
            thermalHardware.kickDrawer();
          } catch (e) {}
        }

        toast.success(`Refunded ${formatCurrency(totalRefund, symbol)} successfully`);
        closeBoliModal();
        onComplete(order);
      } catch (err) {
        toast.error('Refund failed: ' + err.message);
        if (refundBtn) {
          refundBtn.disabled = false;
          refundBtn.textContent = 'Confirm Refund ➔';
        }
      }
    });
  }

  renderModal();
}
