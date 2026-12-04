// BoliFlow POS — Inter-Store Stock Transfer Modal
// Creates stock transfer requisitions between central warehouse/roastery and branch outlets

import { store } from '../../../js/store.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { BoliInput, BoliTextarea } from '../../ui/input.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';

export function openStockTransferModal({ onSave = null } = {}) {
  const outlets = store.outlets || [];
  const products = (store.products || []).filter(p => p.active !== false);

  if (outlets.length < 2) {
    toast.error('At least 2 outlets are required to perform an inter-store stock transfer. Add another outlet in Settings.');
    return;
  }

  if (products.length === 0) {
    toast.error('No products found in catalog.');
    return;
  }

  let sourceOutletId = outlets[0]?.id || 'outlet-1';
  let targetOutletId = outlets[1]?.id || (outlets.find(o => o.id !== sourceOutletId)?.id || 'outlet-2');
  let transferNumber = `TR-${Date.now().toString().slice(-6)}`;
  let notes = '';

  let lineItems = [
    {
      productId: products[0].id,
      variantId: (products[0].variants && products[0].variants.length > 0) ? products[0].variants[0].id : null,
      quantity: 10,
    }
  ];

  function renderModal() {
    const availableTargets = outlets.filter(o => o.id !== sourceOutletId);

    const content = `
      <div class="space-y-5">
        <!-- Route & Metadata -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Transfer #</label>
            <input
              id="tr-number-input"
              type="text"
              value="${transferNumber}"
              class="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Origin / Source Outlet</label>
            <select
              id="tr-source-select"
              class="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              ${outlets.map(o => `
                <option value="${o.id}" ${o.id === sourceOutletId ? 'selected' : ''}>
                  ${o.name} (${o.code || 'MAIN'})
                </option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Destination Outlet</label>
            <select
              id="tr-target-select"
              class="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              ${availableTargets.map(o => `
                <option value="${o.id}" ${o.id === targetOutletId ? 'selected' : ''}>
                  ${o.name} (${o.code || 'BRANCH'})
                </option>
              `).join('')}
            </select>
          </div>
        </div>

        <!-- Transfer Route Banner -->
        <div class="p-3 bg-orange-50 border border-orange-200/80 rounded-2xl flex items-center justify-between text-xs font-bold text-orange-950">
          <div class="flex items-center gap-2">
            <span>🏬 ${outlets.find(o => o.id === sourceOutletId)?.name || 'Source'}</span>
            <span class="text-orange-500 text-base">➔</span>
            <span>📍 ${outlets.find(o => o.id === targetOutletId)?.name || 'Destination'}</span>
          </div>
          <span class="text-[11px] bg-orange-100 text-orange-700 px-2 py-0.5 rounded-md uppercase font-black">Inter-Store Requisition</span>
        </div>

        <!-- Items Table -->
        <div class="border border-slate-200 rounded-2xl overflow-hidden bg-white">
          <div class="max-h-60 overflow-y-auto divide-y divide-slate-100">
            <div class="grid grid-cols-12 gap-2 px-3 py-2 bg-slate-100/70 text-[11px] font-black uppercase text-slate-500">
              <div class="col-span-6">Product &amp; Variant</div>
              <div class="col-span-3 text-center">Transfer Qty</div>
              <div class="col-span-2 text-right">In Stock</div>
              <div class="col-span-1 text-center"></div>
            </div>

            ${lineItems.map((item, idx) => {
              const prod = products.find(p => p.id === item.productId) || products[0];
              const variants = prod.variants || [];
              const liveStock = prod.stock != null ? Number(prod.stock) : '—';

              return `
                <div class="grid grid-cols-12 gap-2 px-3 py-2.5 items-center text-xs hover:bg-slate-50/70 transition">
                  <div class="col-span-6 space-y-1">
                    <select
                      data-tr-idx="${idx}"
                      data-field="productId"
                      class="tr-prod-select w-full px-2 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                    >
                      ${products.map(p => `
                        <option value="${p.id}" ${p.id === prod.id ? 'selected' : ''}>
                          ${p.name} (${p.unit || 'pc'})
                        </option>
                      `).join('')}
                    </select>

                    ${variants.length > 0 ? `
                      <select
                        data-tr-idx="${idx}"
                        data-field="variantId"
                        class="tr-var-select w-full px-2 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                      >
                        ${variants.map(v => `
                          <option value="${v.id}" ${v.id === item.variantId ? 'selected' : ''}>
                            Variant: ${v.name}
                          </option>
                        `).join('')}
                      </select>
                    ` : ''}
                  </div>

                  <div class="col-span-3">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      data-tr-idx="${idx}"
                      data-field="quantity"
                      value="${item.quantity}"
                      class="tr-qty-input w-full px-2 py-1.5 text-center font-bold text-xs bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <div class="col-span-2 text-right font-extrabold text-slate-600">
                    ${liveStock} ${prod.unit || ''}
                  </div>

                  <div class="col-span-1 text-center">
                    <button
                      type="button"
                      data-remove-tr-item="${idx}"
                      class="text-slate-300 hover:text-red-500 text-sm font-bold transition cursor-pointer p-1"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="p-2.5 bg-slate-50/70 border-t border-slate-200 flex justify-between items-center">
            <button
              id="add-tr-row-btn"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
            >
              <span>➕</span>
              <span>Add Another Item</span>
            </button>
            <span class="text-xs text-slate-500 font-semibold">${lineItems.length} item line${lineItems.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        <div>
          ${BoliTextarea({
            id: 'tr-notes-input',
            name: 'notes',
            label: 'Transfer Requisition Notes / Courier Details',
            placeholder: 'e.g., Transfer via internal delivery van #2. Attention branch manager...',
            value: notes,
            rows: 2
          })}
        </div>
      </div>
    `;

    const footer = `
      <div class="flex items-center justify-between w-full">
        <span class="text-xs text-slate-400 font-semibold">Initial Status: <span class="text-amber-600 font-black">DRAFT / DISPATCH READY</span></span>
        <div class="flex items-center gap-2">
          ${BoliButton({
            id: 'cancel-tr-btn',
            label: 'Cancel',
            variant: 'secondary'
          })}
          ${BoliButton({
            id: 'submit-tr-btn',
            label: 'Create Stock Transfer',
            variant: 'primary',
            icon: '🔄'
          })}
        </div>
      </div>
    `;

    openBoliModalWithFooter({
      id: 'stock-transfer-modal',
      title: '🔄 New Inter-Store Stock Transfer',
      content,
      footer,
      size: 'lg'
    });

    attachListeners();
  }

  function attachListeners() {
    document.getElementById('tr-number-input')?.addEventListener('input', (e) => {
      transferNumber = e.target.value;
    });

    document.getElementById('tr-source-select')?.addEventListener('change', (e) => {
      sourceOutletId = e.target.value;
      if (sourceOutletId === targetOutletId) {
        targetOutletId = outlets.find(o => o.id !== sourceOutletId)?.id || '';
      }
      renderModal();
    });

    document.getElementById('tr-target-select')?.addEventListener('change', (e) => {
      targetOutletId = e.target.value;
    });

    document.getElementById('tr-notes-input')?.addEventListener('input', (e) => {
      notes = e.target.value;
    });

    document.getElementById('add-tr-row-btn')?.addEventListener('click', () => {
      lineItems.push({
        productId: products[0].id,
        variantId: (products[0].variants && products[0].variants.length > 0) ? products[0].variants[0].id : null,
        quantity: 5,
      });
      renderModal();
    });

    document.querySelectorAll('[data-remove-tr-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-remove-tr-item'), 10);
        if (lineItems.length <= 1) {
          toast.warning('Transfer requisition must have at least one item');
          return;
        }
        lineItems.splice(idx, 1);
        renderModal();
      });
    });

    document.querySelectorAll('.tr-prod-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.getAttribute('data-tr-idx'), 10);
        const prodId = e.target.value;
        const prod = products.find(p => p.id === prodId) || products[0];
        lineItems[idx].productId = prod.id;
        lineItems[idx].variantId = (prod.variants && prod.variants.length > 0) ? prod.variants[0].id : null;
        renderModal();
      });
    });

    document.querySelectorAll('.tr-var-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.getAttribute('data-tr-idx'), 10);
        lineItems[idx].variantId = e.target.value;
      });
    });

    document.querySelectorAll('.tr-qty-input').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = parseInt(e.target.getAttribute('data-tr-idx'), 10);
        lineItems[idx].quantity = Math.max(1, parseInt(e.target.value, 10) || 1);
      });
    });

    document.getElementById('cancel-tr-btn')?.addEventListener('click', () => {
      closeBoliModal();
    });

    document.getElementById('submit-tr-btn')?.addEventListener('click', async () => {
      if (!sourceOutletId || !targetOutletId || sourceOutletId === targetOutletId) {
        toast.error('Source and Destination outlets must be different');
        return;
      }

      const payload = {
        transferNumber: transferNumber.trim() || `TR-${Date.now().toString().slice(-6)}`,
        sourceOutletId,
        targetOutletId,
        notes: notes.trim(),
        items: lineItems.map(it => ({
          productId: it.productId,
          variantId: it.variantId || null,
          quantity: Number(it.quantity) || 1,
        }))
      };

      try {
        await store.addStockTransfer(payload);
        toast.success(`Created stock transfer ${payload.transferNumber}`);
        closeBoliModal();
        if (typeof onSave === 'function') onSave();
      } catch (err) {
        console.error('[StockTransferModal] Save error:', err);
        toast.error('Failed to create stock transfer');
      }
    });
  }

  renderModal();
}
