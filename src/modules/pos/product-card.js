// BoliFlow Design System — Product Card (POS)

import { formatCurrency } from '../utils/formatters.js';

/**
 * Renders a POS Product Card.
 * @param {Object} product - Product data
 * @param {string} currencySymbol - Currency symbol
 * @param {number} cartCount - How many of this product are in the cart
 * @returns {string} HTML string
 */
export function BoliProductCard({ product, currencySymbol = '$', cartCount = 0 }) {
  return `
    <div 
      data-customize-product-id="${product.id}"
      class="product-card bg-white rounded-3xl p-3 shadow-sm border border-slate-100 flex flex-col justify-between hover:shadow-lg hover:-translate-y-0.5 transition duration-200 group cursor-pointer"
    >
      <div>
        <div class="relative h-44 w-full rounded-2xl overflow-hidden bg-slate-100 mb-3">
          <img 
            src="${product.image}" 
            alt="${product.name}" 
            class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            loading="lazy"
            onerror="this.src='https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'"
          />
          ${cartCount > 0 ? `
            <div class="absolute top-2 right-2 bg-orange-500 text-white font-bold text-xs px-2.5 py-1 rounded-full shadow-md animate-scale-up flex items-center gap-1">
              <span>In Order:</span>
              <span class="text-sm">${cartCount}</span>
            </div>
          ` : ''}
          ${product.isSignature ? `
            <div class="absolute top-2 left-2 bg-amber-500/90 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
              <span>✨ Signature</span>
            </div>
          ` : ''}
        </div>

        <h3 class="font-bold text-slate-900 text-base leading-snug line-clamp-1 group-hover:text-orange-600 transition">
          ${product.name}
        </h3>
        <p class="text-xs text-slate-400 mt-1 line-clamp-2 min-h-[32px] leading-relaxed">
          ${product.description || 'Freshly crafted item for takeaway or cafe dine-in.'}
        </p>
      </div>

      <div class="flex items-center justify-between mt-4 pt-2 border-t border-slate-50">
        <div class="flex items-baseline gap-1">
          <span class="text-lg font-extrabold text-orange-600">
            ${formatCurrency(product.price, currencySymbol)}
          </span>
          <span class="text-xs font-medium text-slate-400">
            / ${product.unit || '1 pc'}
          </span>
        </div>

        <div class="flex items-center gap-1.5">
          <button 
            data-customize-product-id="${product.id}"
            class="px-2.5 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-extrabold text-xs transition"
            title="Customize Options"
          >
            Customize ✨
          </button>

          <button 
            data-quick-add-product-id="${product.id}"
            class="quick-add-btn w-9 h-9 rounded-xl bg-slate-100 hover:bg-orange-500 hover:text-white text-slate-700 font-extrabold text-lg flex items-center justify-center transition active:scale-95 shadow-sm"
            title="Quick Add Default"
          >
            +
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renders a compact product card (for search results or small grids).
 */
export function BoliProductCardCompact({ product, currencySymbol = '$', onClick = '' }) {
  return `
    <div 
      ${onClick ? `onclick="${onClick}"` : ''}
      class="flex items-center gap-3 p-3 rounded-2xl border border-slate-100 hover:bg-slate-50 transition cursor-pointer"
    >
      <img 
        src="${product.image}" 
        alt="${product.name}" 
        class="w-12 h-12 rounded-xl object-cover border border-slate-200"
        onerror="this.src='https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'"
      />
      <div class="flex-1 min-w-0">
        <h4 class="font-bold text-slate-900 text-sm truncate">${product.name}</h4>
        <p class="text-xs text-slate-400 truncate">${product.description || ''}</p>
      </div>
      <span class="font-extrabold text-orange-600 text-sm">${formatCurrency(product.price, currencySymbol)}</span>
    </div>
  `;
}
