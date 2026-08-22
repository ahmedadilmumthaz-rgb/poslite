// BoliFlow Design System — Order Summary (POS)

import { formatCurrency } from '../../../js/utils/formatters.js';

/**
 * Renders the order totals section (subtotal, discount, tax, total).
 * @param {Object} opts
 * @param {Object} opts.calculations - From store.getCartCalculations()
 * @param {string} opts.currencySymbol
 * @param {number} opts.taxRate
 * @returns {string} HTML string
 */
export function BoliOrderSummary({ calculations, currencySymbol = '$', taxRate = 6 }) {
  const { subtotal = 0, discountAmount = 0, taxAmount = 0, grandTotal = 0 } = calculations || {};

  return `
    <div class="space-y-2 text-xs">
      <div class="flex justify-between text-slate-500 font-medium">
        <span>Subtotal</span>
        <span class="font-bold text-slate-800">${formatCurrency(subtotal, currencySymbol)}</span>
      </div>

      <div class="flex justify-between text-slate-500 font-medium">
        <span>Discount sales</span>
        <span class="font-bold text-red-500">
          -${formatCurrency(discountAmount, currencySymbol)}
        </span>
      </div>

      <div class="flex justify-between text-slate-500 font-medium">
        <span>Sales tax (${taxRate}%)</span>
        <span class="font-bold text-slate-800">${formatCurrency(taxAmount, currencySymbol)}</span>
      </div>

      <div class="flex justify-between text-xl font-extrabold text-slate-900 pt-2 border-t border-slate-200">
        <span>Total</span>
        <span class="text-slate-900">${formatCurrency(grandTotal, currencySymbol)}</span>
      </div>
    </div>
  `;
}

/**
 * Renders the discount quick-pick buttons.
 */
export function BoliDiscountPicker({ discountValue = 0, discountType = 'fixed' }) {
  const isActive = (val, type) => {
    if (type === 'percent' && val === 10) return discountType === 'percent' && discountValue === 10;
    return discountType === 'fixed' && discountValue === val;
  };

  return `
    <div class="flex items-center justify-between text-xs mb-2.5 text-slate-500 font-medium">
      <span>Apply Discount:</span>
      <div class="flex gap-1">
        <button data-discount-val="0" class="px-2 py-1 rounded-lg border text-[11px] ${discountValue === 0 ? 'bg-orange-500 text-white border-orange-500 font-bold' : 'bg-white text-slate-600 border-slate-200'}">0%</button>
        <button data-discount-val="5" class="px-2 py-1 rounded-lg border text-[11px] ${isActive(5, 'fixed') ? 'bg-orange-500 text-white border-orange-500 font-bold' : 'bg-white text-slate-600 border-slate-200'}">$5.00</button>
        <button data-discount-val="10" class="px-2 py-1 rounded-lg border text-[11px] ${isActive(10, 'percent') ? 'bg-orange-500 text-white border-orange-500 font-bold' : 'bg-white text-slate-600 border-slate-200'}">10%</button>
      </div>
    </div>
  `;
}

/**
 * Renders the order mode indicator.
 */
export function BoliOrderModeIndicator({ orderType = 'TAKEOUT' }) {
  const label = {
    TAKEOUT: '🛍️ Takeout',
    DINE_IN: '🍽️ Dine-In',
    DELIVERY: '🛵 Delivery'
  }[orderType] || '🛍️ Takeout';

  return `
    <span class="text-xs font-bold text-orange-600">Mode: ${label}</span>
  `;
}
