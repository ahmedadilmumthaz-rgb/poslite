// BoliFlow POS — Split Payments Module
// Allows splitting a single order across multiple payment methods.

import { formatCurrency } from '../../../js/utils/formatters.js';
import { closeBoliModal, openBoliModalWithFooter } from '../../ui/modal.js';
import { bus, EVENTS } from '../../core/events.js';

/**
 * Opens the Split Payment modal.
 * @param {Object} opts
 * @param {number} opts.total - Grand total amount
 * @param {string} opts.symbol - Currency symbol
 * @param {Function} opts.onConfirm - Callback with payments array
 */
export function openSplitPaymentModal({ total = 0, symbol = '$', onConfirm = null }) {
  let payments = [
    { method: 'cash', amount: 0 },
    { method: 'card', amount: 0 }
  ];
  // Keep raw strings per input so typing "1." doesn't get mangled by parseFloat
  const rawValues = { 0: '', 1: '' };

  function getRemaining() {
    const used = payments.reduce((sum, p) => sum + p.amount, 0);
    return Math.round((total - used) * 100) / 100;
  }

  function parseAmount(idx) {
    const raw = (rawValues[idx] || '').replace(/[^0-9.]/g, '');
    if (!raw || raw === '.') return 0;
    const parsed = parseFloat(raw);
    return isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100;
  }

  function updateFooterAndRemaining() {
    const remaining = getRemaining();
    const remEl = document.getElementById('split-remaining');
    if (remEl) remEl.textContent = formatCurrency(remaining, symbol);
    const confirmBtn = document.getElementById('confirm-split-btn');
    if (confirmBtn) {
      confirmBtn.disabled = remaining > 0.01;
      confirmBtn.className = remaining > 0.01
        ? 'h-12 px-6 rounded-2xl bg-orange-500 text-white font-extrabold text-sm transition opacity-50 cursor-not-allowed'
        : 'h-12 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition';
    }
  }

  function renderContent() {
    const remaining = getRemaining();

    const paymentsHtml = payments.map((p, idx) => `
      <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
        <div class="flex items-center gap-2 flex-1">
          <span class="text-sm">${getMethodIcon(p.method)}</span>
          <select data-split-method="${idx}" class="h-9 rounded-lg border border-slate-200 px-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-orange-500">
            <option value="cash" ${p.method === 'cash' ? 'selected' : ''}>💵 Cash</option>
            <option value="card" ${p.method === 'card' ? 'selected' : ''}>💳 Card</option>
            <option value="qr" ${p.method === 'qr' ? 'selected' : ''}>📱 QR Pay</option>
          </select>
        </div>
        <div class="flex items-center gap-1">
          <span class="text-sm font-bold text-slate-400">${symbol}</span>
          <input 
            type="text" 
            inputmode="decimal"
            data-split-amount="${idx}"
            value="${rawValues[idx] !== undefined ? rawValues[idx] : (p.amount || '')}" 
            placeholder="0.00"
            autocomplete="off"
            class="w-28 h-9 rounded-lg border border-slate-200 px-2 text-sm font-extrabold text-slate-900 focus:border-orange-500 focus:outline-none"
          />
        </div>
        ${payments.length > 2 ? `
          <button data-remove-split="${idx}" class="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center text-xs transition">✕</button>
        ` : ''}
      </div>
    `).join('');

    const footerHtml = `
      <div class="flex items-center justify-between gap-4">
        <div>
          <span class="block text-[10px] text-slate-400 uppercase font-bold">Total Due</span>
          <span class="text-xl font-black text-slate-900">${formatCurrency(total, symbol)}</span>
        </div>
        <div class="flex gap-3">
          <button id="cancel-split-btn" class="h-12 px-6 rounded-2xl bg-slate-100 text-slate-700 font-semibold text-sm transition">Cancel</button>
          <button 
            id="confirm-split-btn"
            ${remaining > 0.01 ? 'disabled opacity-50' : ''}
            class="h-12 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition"
          >
            Confirm Split Payment
          </button>
        </div>
      </div>
    `;

    const content = `
      <div class="space-y-3">
        <div class="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white text-center">
          <div class="text-[10px] text-slate-400 uppercase tracking-widest">Total Amount</div>
          <div class="text-3xl font-black text-orange-400 mt-1">${formatCurrency(total, symbol)}</div>
          <div class="text-xs text-slate-400 mt-1">Remaining: <strong id="split-remaining" class="text-white">${formatCurrency(remaining, symbol)}</strong></div>
        </div>
        ${paymentsHtml}
        <button id="add-split-method-btn" class="w-full h-10 rounded-xl border-2 border-dashed border-slate-300 hover:border-orange-400 text-slate-500 hover:text-orange-500 font-bold text-xs transition">
          + Add Payment Method
        </button>
      </div>
    `;

    openBoliModalWithFooter({
      id: 'split-payment-modal',
      title: 'Split Payment',
      content,
      footer: footerHtml,
      size: 'md'
    });

    attachListeners();
  }

  function attachListeners() {
    document.getElementById('cancel-split-btn')?.addEventListener('click', () => closeBoliModal());

    document.getElementById('add-split-method-btn')?.addEventListener('click', () => {
      const newIdx = payments.length;
      payments.push({ method: 'cash', amount: 0 });
      rawValues[newIdx] = '';
      renderContent();
    });

    document.getElementById('confirm-split-btn')?.addEventListener('click', () => {
      // Finalize all amounts from raw values
      payments.forEach((p, i) => { p.amount = parseAmount(i); });
      if (onConfirm) onConfirm(payments.filter(p => p.amount > 0));
      closeBoliModal();
    });

    document.querySelectorAll('[data-split-method]').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.getAttribute('data-split-method'));
        payments[idx].method = e.target.value;
      });
    });

    // Input: store raw text during typing, only parse + update state on blur
    document.querySelectorAll('[data-split-amount]').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = parseInt(e.target.getAttribute('data-split-amount'));
        const raw = e.target.value.replace(/[^0-9.]/g, '');
        // Only allow one decimal point
        const parts = raw.split('.');
        const sanitized = parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : raw;
        rawValues[idx] = sanitized;
        // Don't update payments yet — just update remaining preview
        const used = payments.reduce((sum, p, i) => sum + (i === idx ? parseAmount(idx) : p.amount), 0);
        const remaining = Math.round((total - used) * 100) / 100;
        const remEl = document.getElementById('split-remaining');
        if (remEl) remEl.textContent = formatCurrency(remaining, symbol);
        const confirmBtn = document.getElementById('confirm-split-btn');
        if (confirmBtn) {
          confirmBtn.disabled = remaining > 0.01;
          confirmBtn.className = remaining > 0.01
            ? 'h-12 px-6 rounded-2xl bg-orange-500 text-white font-extrabold text-sm transition opacity-50 cursor-not-allowed'
            : 'h-12 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition';
        }
      });

      // Finalize on blur — commit parsed amount to payments
      input.addEventListener('blur', (e) => {
        const idx = parseInt(e.target.getAttribute('data-split-amount'));
        payments[idx].amount = parseAmount(idx);
      });

      // Place cursor at end on focus for easier editing
      input.addEventListener('focus', (e) => {
        const len = e.target.value.length;
        e.target.setSelectionRange(len, len);
      });
    });

    document.querySelectorAll('[data-remove-split]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.getAttribute('data-remove-split'));
        payments.splice(idx, 1);
        renderContent();
      });
    });
  }

  renderContent();
}

function getMethodIcon(method) {
  return { cash: '💵', card: '💳', qr: '📱' }[method] || '💵';
}
