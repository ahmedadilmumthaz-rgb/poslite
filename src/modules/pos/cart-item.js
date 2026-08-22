// BoliFlow Design System — Cart Item (POS)

import { formatCurrency } from '../../../js/utils/formatters.js';

/**
 * Renders a cart item row in the checkout sidebar.
 * @param {Object} item - Cart item with product data
 * @param {string} currencySymbol
 * @returns {string} HTML string
 */
export function BoliCartItem({ item, currencySymbol = '$' }) {
  const product = item.product || { name: 'Item', image: '' };
  const lineKey = item.lineId || item.productId || '';
  const modifiers = item.selectedModifiers || [];

  return `
    <div class="cart-item-row flex items-start gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-3 hover:bg-slate-100/80 transition group">
      <img 
        src="${product.image || 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'}" 
        alt="${product.name}" 
        class="w-12 h-12 rounded-xl object-cover border border-slate-200/60 shrink-0 mt-0.5"
        onerror="this.src='https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'"
      />
      
      <div class="flex-1 min-w-0">
        <h4 class="font-bold text-slate-900 text-xs leading-snug truncate group-hover:text-orange-600 transition">
          ${product.name}
        </h4>

        ${modifiers.length > 0 ? `
          <div class="flex flex-wrap gap-1 mt-1">
            ${modifiers.map(m => `
              <span class="px-1.5 py-0.5 rounded bg-amber-100/70 text-amber-900 text-[9px] font-bold">
                + ${m.name} ${m.price > 0 ? `($${m.price.toFixed(2)})` : ''}
              </span>
            `).join('')}
          </div>
        ` : ''}

        ${item.prepNotes ? `
          <div class="text-[10px] text-orange-600 font-semibold italic mt-0.5">
            📝 "${item.prepNotes}"
          </div>
        ` : ''}

        <div class="flex items-center gap-1.5 mt-1.5">
          <span class="text-orange-600 font-black text-sm">
            ${formatCurrency(item.itemTotal, currencySymbol)}
          </span>
          <span class="text-[10px] text-slate-400">
            (${formatCurrency(item.price, currencySymbol)} ea)
          </span>
        </div>
      </div>

      ${BoliQuantityStepper({ lineId: lineKey, qty: item.qty })}

      <button 
        data-remove-line-id="${lineKey}"
        class="text-slate-300 hover:text-red-500 text-xs p-1 transition opacity-60 group-hover:opacity-100"
        title="Remove Item"
      >
        ✕
      </button>
    </div>
  `;
}

/**
 * Renders a quantity stepper (+/- buttons).
 */
export function BoliQuantityStepper({ lineId = '', qty = 0 }) {
  return `
    <div class="flex items-center gap-1 bg-white rounded-xl border border-slate-200 p-1 shadow-sm shrink-0">
      <button 
        data-qty-btn="-1" 
        data-line-id="${lineId}"
        class="w-6 h-6 rounded-lg hover:bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-xs transition"
      >
        -
      </button>
      <span class="w-5 text-center font-bold text-slate-800 text-xs">${qty}</span>
      <button 
        data-qty-btn="1" 
        data-line-id="${lineId}"
        class="w-6 h-6 rounded-lg hover:bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-xs transition"
      >
        +
      </button>
    </div>
  `;
}
