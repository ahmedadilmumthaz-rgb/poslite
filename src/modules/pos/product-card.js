// BoliFlow Design System — Product Card (POS)

import { formatCurrency } from '../../../js/utils/formatters.js';
import { countBadgeClasses } from '../../core/theme.js';

/**
 * Renders a POS Product Card.
 * @param {Object} product - Product data
 * @param {string} currencySymbol - Currency symbol
 * @param {number} cartCount - How many of this product are in the cart
 * @param {boolean} customizable - Whether the product has modifier groups to customize
 * @returns {string} HTML string
 */
export function BoliProductCard({ product, currencySymbol = '$', cartCount = 0, customizable = false, hasRequiredModifiers = false }) {
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const isWeighted = product.isWeighted === true;

  const cardAttr = isWeighted
    ? `data-scale-product-id="${product.id}"`
    : (hasVariants
        ? `data-variant-product-id="${product.id}"`
        : (customizable ? `data-customize-product-id="${product.id}"` : `data-quick-add-product-id="${product.id}"`));

  const outOfStock = product.trackStock === true && (Number(product.stock) || 0) <= 0;

  const quickAddBtn = isWeighted ? `
    <button
      data-scale-product-id="${product.id}"
      class="flex-1 min-w-0 h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm border border-emerald-200"
      title="Weigh on Digital Scale"
    >
      <span>⚖️ Weigh & Add</span>
    </button>
  ` : hasVariants ? `
    <button
      data-variant-product-id="${product.id}"
      class="flex-1 min-w-0 h-10 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm border border-orange-200/80"
      title="Choose Size / Option"
    >
      <span>Select Size</span>
      <span class="text-[10px] bg-orange-200/90 text-orange-900 px-1.5 py-0.5 rounded-full font-black">${product.variants.length}</span>
    </button>
  ` : hasRequiredModifiers ? `
    <button
      data-customize-product-id="${product.id}"
      class="flex-1 min-w-0 h-10 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 font-extrabold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm border border-orange-200/80"
      title="Customize Required Options"
    >
      <span>Customize ✨</span>
    </button>
  ` : customizable ? `
    <button
      data-quick-add-product-id="${product.id}"
      class="quick-add-btn w-10 h-10 rounded-xl bg-slate-900 hover:bg-orange-500 text-white font-extrabold text-lg flex items-center justify-center transition active:scale-95 shadow-sm shrink-0"
      title="Quick Add Default"
    >
      +
    </button>
  ` : `
    <button
      data-quick-add-product-id="${product.id}"
      class="quick-add-btn flex-1 min-w-0 h-10 rounded-xl bg-slate-900 hover:bg-orange-500 text-white font-extrabold text-sm flex items-center justify-center transition active:scale-95 shadow-sm"
      title="Add to Order"
    >
      + Add
    </button>
  `;

  const customizeBtn = (!hasVariants && customizable && !hasRequiredModifiers) ? `
    <button
      class="w-full h-9 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-extrabold text-xs flex items-center justify-center gap-1 transition border border-orange-100"
      title="Customize Options"
    >
      Customize ✨
    </button>
  ` : '';

  // Calculate display price
  let displayPriceHtml = '';
  if (hasVariants) {
    const prices = product.variants.map(v => Number(v.price) || 0);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    if (minP !== maxP) {
      displayPriceHtml = `<span class="text-xs font-semibold text-slate-400 mr-1">from</span>${formatCurrency(minP, currencySymbol)}`;
    } else {
      displayPriceHtml = formatCurrency(minP, currencySymbol);
    }
  } else {
    displayPriceHtml = formatCurrency(product.price, currencySymbol);
  }

  return `
    <div 
      ${cardAttr}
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
          ${outOfStock ? `
            <div class="absolute top-2 left-1/2 -translate-x-1/2 bg-red-600/95 text-white text-[10px] font-black px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-md">
              <span>✖ OUT OF STOCK</span>
            </div>
          ` : ''}
          ${hasVariants ? `
            <div class="absolute bottom-2 left-2 bg-slate-900/85 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
              <span>🏷️ ${product.variants.length} Sizes</span>
            </div>
          ` : ''}
          ${cartCount > 0 ? `
            <div class="absolute top-2 right-2 ${countBadgeClasses.primary} shadow-md animate-scale-up flex items-center gap-1">
              <span>In Order:</span>
              <span class="text-sm">${cartCount}</span>
            </div>
          ` : ''}
          ${product.isSignature ? `
            <div class="absolute top-2 left-2 bg-amber-500/90 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
              <span>✨ Signature</span>
            </div>
          ` : ''}
          ${isWeighted ? `
            <div class="absolute bottom-2 left-2 bg-emerald-950/85 backdrop-blur-sm text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm border border-emerald-500/30">
              <span>⚖️ By Weight (${product.unit || 'kg'})</span>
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

      <div class="flex flex-col gap-2 mt-4 pt-2 border-t border-slate-50">
        <div class="flex items-baseline gap-1">
          <span class="text-lg font-extrabold text-orange-600">
            ${displayPriceHtml}
          </span>
          <span class="text-xs font-medium text-slate-400">
            / ${product.unit || '1 pc'}
          </span>
        </div>

        <div class="flex ${(customizable && !hasVariants) ? 'justify-end' : ''}">
          ${quickAddBtn}
        </div>
        ${customizeBtn}
      </div>
    </div>
  `;
}
