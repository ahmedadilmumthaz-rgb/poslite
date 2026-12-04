// BoliFlow POS — Inventory Wastage & Spoilage Write-Off Modal
// Logs operational stock write-offs (expired, damaged, spillage) and automatically records expenses

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { bus, EVENTS } from '../../core/events.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';

export const WASTAGE_REASONS = [
  { id: 'EXPIRED', label: '⏰ Expired / Past Shelf Life' },
  { id: 'DAMAGED', label: '📦 Damaged / Broken Packaging' },
  { id: 'SPILLAGE', label: '💧 Spillage / Prep Waste / Dropped' },
  { id: 'QUALITY_ISSUE', label: '👅 Quality / Taste Test Failure' },
  { id: 'THEFT', label: '🕵️ Theft / Missing Count' },
  { id: 'OTHER', label: '📝 Other Operational Loss' }
];

export function openWastageModal({ defaultProductId = null } = {}) {
  const symbol = store.settings.currencySymbol || '$';
  const products = (store.products || []).filter(p => p.active !== false);

  if (products.length === 0) {
    toast.error('No products found in catalog.');
    return;
  }

  let selectedProductId = defaultProductId || products[0].id;
  let selectedVariantId = null;
  let wastageQty = 1;
  let selectedReason = 'EXPIRED';
  let notes = '';

  function getSelectedProduct() {
    return products.find(p => p.id === selectedProductId) || products[0];
  }

  function getSelectedVariant(prod) {
    if (!prod || !Array.isArray(prod.variants) || prod.variants.length === 0) return null;
    return prod.variants.find(v => v.id === selectedVariantId) || prod.variants[0];
  }

  function getCurrentStock(prod, variant) {
    if (variant && variant.stock != null) return Number(variant.stock) || 0;
    if (prod && prod.stock != null) return Number(prod.stock) || 0;
    return 0;
  }

  function getUnitCost(prod, variant) {
    if (variant && variant.price != null) return Number(variant.price) || 0;
    return Number(prod?.price) || 0;
  }

  let unitCost = getUnitCost(getSelectedProduct(), getSelectedVariant(getSelectedProduct()));

  function renderContent() {
    const prod = getSelectedProduct();
    const hasVariants = Array.isArray(prod.variants) && prod.variants.length > 0;
    const variant = hasVariants ? getSelectedVariant(prod) : null;
    const currentStock = getCurrentStock(prod, variant);
    const unitLabel = prod.unit || 'units';
    const totalLoss = Math.round(wastageQty * unitCost * 100) / 100;

    const variantOptionsHtml = hasVariants ? `
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Product Variant / Size</label>
        <select id="wastage-variant-select" class="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
          ${prod.variants.map(v => `
            <option value="${v.id}" ${variant && variant.id === v.id ? 'selected' : ''}>
              ${v.name} (Stock: ${v.stock != null ? v.stock : '∞'}) — ${formatCurrency(v.price || prod.price, symbol)}
            </option>
          `).join('')}
        </select>
      </div>
    ` : '';

    return `
      <div class="space-y-4">
        <!-- PRODUCT SELECTION -->
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Select Product to Write Off</label>
          <select id="wastage-product-select" class="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
            ${products.map(p => `
              <option value="${p.id}" ${p.id === selectedProductId ? 'selected' : ''}>
                ${p.name} ${p.trackStock ? `(Stock: ${p.stock != null ? p.stock : 0})` : '(Made-to-order)'}
              </option>
            `).join('')}
          </select>
        </div>

        ${variantOptionsHtml}

        <!-- CURRENT STOCK & QUANTITY TO WRITE OFF -->
        <div class="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
          <div>
            <div class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Current Stock</div>
            <div class="text-xl font-black ${currentStock <= 0 ? 'text-red-600' : 'text-slate-900'} mt-0.5">
              ${currentStock} <span class="text-xs font-semibold text-slate-500">${unitLabel}</span>
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Quantity Wasted</label>
            <div class="flex items-center gap-1.5">
              <input 
                id="wastage-qty-input" 
                type="number" 
                step="any" 
                min="0.01" 
                value="${wastageQty}" 
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-black text-slate-900 focus:border-orange-500 focus:outline-none bg-white"
              />
            </div>
          </div>
        </div>

        <!-- REASON & UNIT COST -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Wastage Reason</label>
            <select id="wastage-reason-select" class="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
              ${WASTAGE_REASONS.map(r => `
                <option value="${r.id}" ${r.id === selectedReason ? 'selected' : ''}>
                  ${r.label}
                </option>
              `).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Estimated Unit Value / Cost</label>
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-bold text-slate-400 pl-1">${symbol}</span>
              <input 
                id="wastage-cost-input" 
                type="number" 
                step="0.01" 
                min="0" 
                value="${unitCost}" 
                class="flex-1 h-11 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 focus:border-orange-500 focus:outline-none bg-white"
              />
            </div>
          </div>
        </div>

        <!-- TOTAL LOSS BANNER -->
        <div class="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between">
          <div>
            <div class="text-[11px] font-bold text-red-700 uppercase tracking-wider">Total Financial Loss</div>
            <div class="text-[10px] text-red-500 mt-0.5">Will be logged automatically to Expenses under <strong>WASTAGE</strong></div>
          </div>
          <div id="wastage-total-loss" class="text-2xl font-black text-red-600">
            ${formatCurrency(totalLoss, symbol)}
          </div>
        </div>

        <!-- NOTES -->
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Incident / Log Notes (Optional)</label>
          <input 
            id="wastage-notes-input" 
            type="text" 
            value="${notes}" 
            placeholder="e.g. Dropped during lunch rush by prep staff..." 
            class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
          />
        </div>
      </div>
    `;
  }

  function attachListeners() {
    document.getElementById('cancel-wastage-btn')?.addEventListener('click', closeBoliModal);

    document.getElementById('wastage-product-select')?.addEventListener('change', (e) => {
      selectedProductId = e.target.value;
      const prod = getSelectedProduct();
      selectedVariantId = (Array.isArray(prod.variants) && prod.variants.length > 0) ? prod.variants[0].id : null;
      unitCost = getUnitCost(prod, getSelectedVariant(prod));
      updateModalUi();
    });

    document.getElementById('wastage-variant-select')?.addEventListener('change', (e) => {
      selectedVariantId = e.target.value;
      const prod = getSelectedProduct();
      unitCost = getUnitCost(prod, getSelectedVariant(prod));
      updateModalUi();
    });

    document.getElementById('wastage-qty-input')?.addEventListener('input', (e) => {
      wastageQty = Math.max(0, parseFloat(e.target.value) || 0);
      updateTotalLossBanner();
    });

    document.getElementById('wastage-cost-input')?.addEventListener('input', (e) => {
      unitCost = Math.max(0, parseFloat(e.target.value) || 0);
      updateTotalLossBanner();
    });

    document.getElementById('wastage-reason-select')?.addEventListener('change', (e) => {
      selectedReason = e.target.value;
    });

    document.getElementById('wastage-notes-input')?.addEventListener('input', (e) => {
      notes = e.target.value;
    });

    document.getElementById('confirm-wastage-btn')?.addEventListener('click', async () => {
      if (wastageQty <= 0) {
        toast.error('Please enter a valid wastage quantity.');
        return;
      }

      const prod = getSelectedProduct();
      const variant = getSelectedVariant(prod);
      const totalLoss = Math.round(wastageQty * unitCost * 100) / 100;
      const reasonObj = WASTAGE_REASONS.find(r => r.id === selectedReason) || WASTAGE_REASONS[0];
      const prodName = variant ? `${prod.name} (${variant.name})` : prod.name;

      // 1. Decrement Stock
      if (variant && Array.isArray(prod.variants)) {
        const updatedVariants = prod.variants.map(v => {
          if (v.id === variant.id && v.stock != null) {
            return { ...v, stock: Math.max(0, (Number(v.stock) || 0) - wastageQty) };
          }
          return v;
        });
        await store.updateProduct(prod.id, { variants: updatedVariants });
      } else if (prod.stock != null) {
        const nextStock = Math.max(0, (Number(prod.stock) || 0) - wastageQty);
        await store.updateProduct(prod.id, { stock: nextStock });
      }

      // 2. Automatically log expense in store
      await store.addExpense({
        title: `Wastage: ${prodName} (${wastageQty} ${prod.unit || 'units'} - ${reasonObj.label})`,
        category: 'WASTAGE',
        amount: totalLoss,
        paymentMethod: 'CASH',
        reference: `WASTE-${Date.now().toString().slice(-6)}`,
        notes: notes ? `Reason: ${reasonObj.label}. ${notes}` : `Reason: ${reasonObj.label}`,
        date: new Date().toISOString(),
      });

      bus.emit(EVENTS.PRODUCT_UPDATED, { productId: prod.id });
      toast.success(`Logged wastage of ${wastageQty} ${prod.unit || 'units'} (${formatCurrency(totalLoss, symbol)})`);
      closeBoliModal();
    });
  }

  function updateTotalLossBanner() {
    const totalLoss = Math.round(wastageQty * unitCost * 100) / 100;
    const banner = document.getElementById('wastage-total-loss');
    if (banner) banner.textContent = formatCurrency(totalLoss, symbol);
  }

  function updateModalUi() {
    const modalContainer = document.getElementById('wastage-modal-body');
    if (modalContainer) {
      modalContainer.innerHTML = renderContent();
      attachListeners();
    }
  }

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-wastage-btn', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ 
        id: 'confirm-wastage-btn', 
        label: 'Confirm Spoilage Write-Off', 
        variant: 'danger', 
        icon: '🗑️',
        className: 'flex-1' 
      })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'wastage-modal',
    title: 'Log Inventory Wastage & Spoilage',
    content: `<div id="wastage-modal-body">${renderContent()}</div>`,
    footer,
    size: 'md'
  });

  attachListeners();
}
