// BoliFlow Design System — Order Summary (POS)

import { formatCurrency } from '../../../js/utils/formatters.js';
import { store } from '../../../js/store.js';

/**
 * Renders the order totals section (subtotal, discount, tax, service charge, total).
 * @param {Object} opts
 * @param {Object} opts.calculations - From store.getCartCalculations()
 * @param {string} opts.currencySymbol
 * @param {number} opts.taxRate
 * @param {boolean} [opts.taxEnabled]
 * @param {boolean} [opts.serviceChargeEnabled]
 * @param {number} [opts.serviceChargeRate]
 * @returns {string} HTML string
 */
export function BoliOrderSummary({ calculations, currencySymbol = '$', taxRate = 6, taxEnabled = true, taxLabel = 'Tax', serviceChargeEnabled = false, serviceChargeRate = 0 }) {
  const { subtotal = 0, discountAmount = 0, taxAmount = 0, serviceChargeAmount = 0, grandTotal = 0 } = calculations || {};
  const currentTaxLabel = taxLabel || calculations?.taxLabel || 'Tax';
  const currentTaxRate = taxRate !== undefined ? taxRate : (calculations?.taxRate || 0);
  const currentServiceRate = serviceChargeRate !== undefined ? serviceChargeRate : (calculations?.serviceChargeRate || 0);

  const taxLine = (taxEnabled && currentTaxRate > 0) ? `
      <div class="flex justify-between text-slate-500 font-medium">
        <span>${currentTaxLabel} (${currentTaxRate}%)</span>
        <span class="font-bold text-slate-800">${formatCurrency(taxAmount, currencySymbol)}</span>
      </div>
  ` : '';

  const serviceChargeLine = (serviceChargeEnabled && currentServiceRate > 0) ? `
      <div class="flex justify-between text-slate-500 font-medium">
        <span>Service charge (${currentServiceRate}%)</span>
        <span class="font-bold text-slate-800">${formatCurrency(serviceChargeAmount, currencySymbol)}</span>
      </div>
  ` : '';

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

      ${calculations?.loyaltyDiscount > 0 ? `
        <div class="flex justify-between text-amber-700 font-medium">
          <span>⭐ Loyalty Points (${calculations.redeemedPoints} pts)</span>
          <span class="font-bold text-amber-600">-${formatCurrency(calculations.loyaltyDiscount, currencySymbol)}</span>
        </div>
      ` : ''}

      ${taxLine}

      ${serviceChargeLine}
      ${calculations?.deliveryFee > 0 ? `
        <div class="flex justify-between text-slate-500 font-medium">
          <span>🛵 Delivery Fee</span>
          <span class="font-bold text-slate-800">${formatCurrency(calculations.deliveryFee, currencySymbol)}</span>
        </div>
      ` : ''}
      <div class="flex justify-between items-baseline text-xl font-extrabold text-slate-900 pt-2 border-t border-slate-200">
        <div>
          <span>Total</span>
          ${(store.settings?.fxEnabled !== false && store.settings?.secondaryCurrencyRate && store.convertToSecondary) ? `
            <div class="text-[11px] font-bold text-slate-400">
              ≈ ${store.settings.secondaryCurrencySymbol || '€'}${store.convertToSecondary(grandTotal)} ${store.settings.secondaryCurrencyCode || 'EUR'}
            </div>
          ` : ''}
        </div>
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
