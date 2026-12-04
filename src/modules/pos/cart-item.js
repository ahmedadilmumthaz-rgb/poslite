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
  const course = item.course || 'MAINS';
  const courseBadges = {
    STARTER: { label: '🥗 Starter', class: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100' },
    MAINS: { label: '🍽️ Mains', class: 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100' },
    DESSERT: { label: '🍰 Dessert', class: 'bg-pink-50 text-pink-800 border-pink-200 hover:bg-pink-100' },
    DRINKS: { label: '☕ Drinks', class: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100' }
  };
  const courseConfig = courseBadges[course] || courseBadges.MAINS;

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

        <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
          <button
            type="button"
            data-cycle-course-line-id="${lineKey}"
            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black border transition cursor-pointer select-none ${courseConfig.class}"
            title="Dining Course — Click to cycle: Drinks → Starter → Mains → Dessert"
          >
            <span>${courseConfig.label}</span>
            <span class="text-[8px] opacity-60">↻</span>
          </button>
          ${item.variantName ? `
            <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-extrabold border border-blue-100">
              🏷️ ${item.variantName}
            </span>
          ` : ''}
        </div>

        ${item.isCombo ? `
          <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 text-[10px] font-black mt-0.5 border border-purple-200">
            <span>✨ Meal Combo Bundle</span>
          </div>
          ${Array.isArray(item.comboSelections) && item.comboSelections.length > 0 ? `
            <div class="mt-1 space-y-0.5">
              ${item.comboSelections.map(sel => `
                <div class="text-[10px] text-slate-600 flex items-center justify-between bg-white/70 px-1.5 py-0.5 rounded border border-slate-200/60">
                  <span class="font-semibold text-slate-700 truncate mr-1">• ${sel.productName || 'Choice'}</span>
                  ${sel.upcharge > 0 ? `<span class="font-bold text-amber-600 text-[9px] shrink-0">+${formatCurrency(sel.upcharge, currencySymbol)}</span>` : '<span class="text-[9px] text-emerald-600 font-semibold shrink-0">Inc.</span>'}
                </div>
              `).join('')}
            </div>
          ` : ''}
        ` : ''}

        ${item.isWeighted ? `
          <div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold mt-0.5 border border-emerald-200">
            <span>⚖️ ${Number(item.netWeightKg || item.qty).toFixed(3)} ${item.unit || 'kg'} (Tare: ${Number(item.tareKg || 0).toFixed(3)})</span>
          </div>
        ` : ''}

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
            (${formatCurrency(item.price, currencySymbol)} ${item.isWeighted ? `/${item.unit || 'kg'}` : 'ea'})
          </span>
        </div>
      </div>

      ${BoliQuantityStepper({ lineId: lineKey, qty: item.qty, isWeighted: item.isWeighted, unit: item.unit })}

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
 * Renders a quantity stepper (+/- buttons or weighted badge).
 */
export function BoliQuantityStepper({ lineId = '', qty = 0, isWeighted = false, unit = 'kg' }) {
  if (isWeighted) {
    return `
      <div class="flex items-center gap-1 bg-emerald-50 rounded-xl border border-emerald-200 px-2 py-1 shadow-xs shrink-0">
        <span class="font-mono font-bold text-emerald-900 text-xs">${Number(qty).toFixed(3)} ${unit}</span>
      </div>
    `;
  }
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
