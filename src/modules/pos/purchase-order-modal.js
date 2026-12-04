// BoliFlow POS — Purchase Order Creation Modal
// Create supply orders, select vendors, line items, and auto-replenish low stock items

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { BoliInput, BoliSelect, BoliTextarea } from '../../ui/input.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';
import { openSupplierModal } from './supplier-modal.js';

export function openPurchaseOrderModal({ defaultSupplierId = null, onSave = null } = {}) {
  const symbol = store.settings.currencySymbol || '$';
  const products = (store.products || []).filter(p => p.active !== false);

  if (products.length === 0) {
    toast.error('No products found in catalog. Add products before creating a purchase order.');
    return;
  }

  const suppliers = store.suppliers || [];

  // Default expected date: 3 days from now
  const defaultExpected = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
  const defaultPoNumber = `PO-${Date.now().toString().slice(-6)}`;

  let selectedSupplierId = defaultSupplierId || (suppliers[0]?.id || '');
  let poNumber = defaultPoNumber;
  let expectedDate = defaultExpected;
  let taxRate = 0; // tax amount
  let notes = '';

  // Initial line item: 1st product
  let lineItems = [
    {
      productId: products[0].id,
      variantId: (products[0].variants && products[0].variants.length > 0) ? products[0].variants[0].id : null,
      quantityOrdered: 10,
      unitCost: getProductDefaultCost(products[0])
    }
  ];

  function getProductDefaultCost(prod, variantId = null) {
    if (variantId && Array.isArray(prod.variants)) {
      const v = prod.variants.find(item => item.id === variantId);
      if (v && v.cost != null) return Number(v.cost);
      if (v && v.price != null) return Math.round(Number(v.price) * 0.45 * 100) / 100;
    }
    if (prod.cost != null) return Number(prod.cost);
    if (prod.costPrice != null) return Number(prod.costPrice);
    // Estimated wholesale cost: ~45% of retail price
    return Math.round((Number(prod.price) || 5) * 0.45 * 100) / 100;
  }

  function autoFillLowStock() {
    const lowStockItems = [];
    products.forEach(p => {
      if (!p.trackStock) return;

      if (Array.isArray(p.variants) && p.variants.length > 0) {
        p.variants.forEach(v => {
          const vStock = Number(v.stock) || 0;
          const thresh = p.lowStockThreshold != null ? Number(p.lowStockThreshold) : 5;
          if (vStock <= thresh) {
            const reorderTarget = Math.max(20, thresh * 3);
            const qtyNeeded = Math.max(5, reorderTarget - vStock);
            lowStockItems.push({
              productId: p.id,
              variantId: v.id,
              quantityOrdered: qtyNeeded,
              unitCost: getProductDefaultCost(p, v.id)
            });
          }
        });
      } else {
        const stock = Number(p.stock) || 0;
        const thresh = p.lowStockThreshold != null ? Number(p.lowStockThreshold) : 5;
        if (stock <= thresh) {
          const reorderTarget = Math.max(20, thresh * 3);
          const qtyNeeded = Math.max(5, reorderTarget - stock);
          lowStockItems.push({
            productId: p.id,
            variantId: null,
            quantityOrdered: qtyNeeded,
            unitCost: getProductDefaultCost(p)
          });
        }
      }
    });

    if (lowStockItems.length === 0) {
      toast.info('No low-stock items detected in inventory!');
      return;
    }

    lineItems = lowStockItems;
    toast.success(`Auto-populated ${lowStockItems.length} low-stock item(s)`);
    renderModal();
  }

  function calculateTotals() {
    const subtotal = lineItems.reduce((acc, it) => acc + (Number(it.quantityOrdered) || 0) * (Number(it.unitCost) || 0), 0);
    const tax = Number(taxRate) || 0;
    const total = subtotal + tax;
    return { subtotal, tax, total };
  }

  function renderModal() {
    const { subtotal, tax, total } = calculateTotals();
    const currentSuppliers = store.suppliers || [];

    const content = `
      <div class="space-y-5">
        <!-- Top Metadata Row -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">PO Number</label>
            <input
              id="po-number-input"
              type="text"
              value="${poNumber}"
              class="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-xs font-bold text-slate-700">Vendor / Supplier</label>
              <button id="quick-add-supp-btn" type="button" class="text-[11px] font-bold text-orange-600 hover:text-orange-700 cursor-pointer">+ New</button>
            </div>
            <select
              id="po-supplier-select"
              class="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="">-- Select Supplier --</option>
              ${currentSuppliers.map(s => `
                <option value="${s.id}" ${s.id === selectedSupplierId ? 'selected' : ''}>
                  ${s.name} ${s.contactPerson ? `(${s.contactPerson})` : ''}
                </option>
              `).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Expected Delivery Date</label>
            <input
              id="po-expected-date"
              type="date"
              value="${expectedDate}"
              class="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
        </div>

        <!-- Line Items Section Header & Auto-Fill -->
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-black text-slate-900 tracking-tight">Order Line Items</h3>
            <p class="text-xs text-slate-400">Specify quantities and wholesale unit costs</p>
          </div>
          <button
            id="autofill-low-stock-btn"
            type="button"
            class="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
          >
            <span>⚡</span>
            <span>Auto-Fill Low Stock</span>
          </button>
        </div>

        <!-- Line Items Table -->
        <div class="border border-slate-200 rounded-2xl overflow-hidden bg-white">
          <div class="max-h-60 overflow-y-auto divide-y divide-slate-100">
            <div class="grid grid-cols-12 gap-2 px-3 py-2 bg-slate-100/70 text-[11px] font-black uppercase text-slate-500">
              <div class="col-span-5">Product &amp; Variant</div>
              <div class="col-span-2 text-center">Qty</div>
              <div class="col-span-2 text-right">Cost (${symbol})</div>
              <div class="col-span-2 text-right">Total (${symbol})</div>
              <div class="col-span-1 text-center"></div>
            </div>

            ${lineItems.map((item, idx) => {
              const prod = products.find(p => p.id === item.productId) || products[0];
              const variants = prod.variants || [];
              const lineTotal = (Number(item.quantityOrdered) || 0) * (Number(item.unitCost) || 0);

              return `
                <div class="grid grid-cols-12 gap-2 px-3 py-2.5 items-center text-xs hover:bg-slate-50/70 transition">
                  <!-- Product & Variant Selection -->
                  <div class="col-span-5 space-y-1">
                    <select
                      data-item-idx="${idx}"
                      data-field="productId"
                      class="po-product-select w-full px-2 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                    >
                      ${products.map(p => `
                        <option value="${p.id}" ${p.id === prod.id ? 'selected' : ''}>
                          ${p.name} (${p.unit || 'unit'})
                        </option>
                      `).join('')}
                    </select>

                    ${variants.length > 0 ? `
                      <select
                        data-item-idx="${idx}"
                        data-field="variantId"
                        class="po-variant-select w-full px-2 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                      >
                        ${variants.map(v => `
                          <option value="${v.id}" ${v.id === item.variantId ? 'selected' : ''}>
                            Variant: ${v.name}
                          </option>
                        `).join('')}
                      </select>
                    ` : ''}
                  </div>

                  <!-- Quantity -->
                  <div class="col-span-2">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      data-item-idx="${idx}"
                      data-field="quantityOrdered"
                      value="${item.quantityOrdered}"
                      class="po-qty-input w-full px-2 py-1.5 text-center font-bold text-xs bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <!-- Unit Cost -->
                  <div class="col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      data-item-idx="${idx}"
                      data-field="unitCost"
                      value="${item.unitCost}"
                      class="po-cost-input w-full px-2 py-1.5 text-right font-bold text-xs bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-500"
                    />
                  </div>

                  <!-- Line Total -->
                  <div class="col-span-2 text-right font-black text-slate-900 text-xs">
                    ${formatCurrency(lineTotal, symbol)}
                  </div>

                  <!-- Delete Row -->
                  <div class="col-span-1 text-center">
                    <button
                      type="button"
                      data-remove-item="${idx}"
                      class="text-slate-300 hover:text-red-500 text-sm font-bold transition cursor-pointer p-1"
                      title="Remove line item"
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
              id="add-item-row-btn"
              type="button"
              class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
            >
              <span>➕</span>
              <span>Add Another Item</span>
            </button>
            <span class="text-xs text-slate-500 font-semibold">${lineItems.length} item${lineItems.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        <!-- Summary & Notes -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            ${BoliTextarea({
              id: 'po-notes',
              name: 'notes',
              label: 'Notes / Receiving Instructions',
              placeholder: 'e.g., Deliver to kitchen back entrance. Inspect temperature on arrival.',
              value: notes,
              rows: 3
            })}
          </div>

          <div class="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
            <div class="flex justify-between items-center text-xs text-slate-600">
              <span>Subtotal:</span>
              <span class="font-extrabold text-slate-800">${formatCurrency(subtotal, symbol)}</span>
            </div>
            <div class="flex justify-between items-center text-xs text-slate-600">
              <span>Freight / Tax (${symbol}):</span>
              <input
                id="po-tax-input"
                type="number"
                min="0"
                step="0.01"
                value="${taxRate}"
                class="w-24 px-2 py-1 text-right text-xs font-bold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
            <div class="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black text-slate-900">
              <span>Total PO Value:</span>
              <span class="text-orange-600 font-black text-base">${formatCurrency(total, symbol)}</span>
            </div>
          </div>
        </div>
      </div>
    `;

    const footer = `
      <div class="flex items-center justify-between w-full">
        <span class="text-xs text-slate-400 font-semibold">Status: <span class="text-amber-600 font-black">DRAFT / ORDERED</span></span>
        <div class="flex items-center gap-2">
          ${BoliButton({
            id: 'cancel-po-btn',
            label: 'Cancel',
            variant: 'secondary'
          })}
          ${BoliButton({
            id: 'submit-po-btn',
            label: 'Create Purchase Order',
            variant: 'primary',
            icon: '📋'
          })}
        </div>
      </div>
    `;

    openBoliModalWithFooter({
      id: 'purchase-order-modal',
      title: '📋 Create Purchase Order',
      content,
      footer,
      size: 'xl'
    });

    attachListeners();
  }

  function attachListeners() {
    // Quick add supplier
    document.getElementById('quick-add-supp-btn')?.addEventListener('click', () => {
      openSupplierModal(null, () => {
        // Re-open PO modal with new supplier
        renderModal();
      });
    });

    // PO number change
    document.getElementById('po-number-input')?.addEventListener('input', (e) => {
      poNumber = e.target.value;
    });

    // Supplier change
    document.getElementById('po-supplier-select')?.addEventListener('change', (e) => {
      selectedSupplierId = e.target.value;
    });

    // Expected date
    document.getElementById('po-expected-date')?.addEventListener('input', (e) => {
      expectedDate = e.target.value;
    });

    // Notes
    document.getElementById('po-notes')?.addEventListener('input', (e) => {
      notes = e.target.value;
    });

    // Tax
    document.getElementById('po-tax-input')?.addEventListener('input', (e) => {
      taxRate = parseFloat(e.target.value) || 0;
      const { subtotal, total } = calculateTotals();
      // Update displayed total without full re-render
      const totalDisplay = document.querySelector('.text-orange-600.font-black.text-base');
      if (totalDisplay) totalDisplay.textContent = formatCurrency(total, symbol);
    });

    // Auto-fill low stock
    document.getElementById('autofill-low-stock-btn')?.addEventListener('click', () => {
      autoFillLowStock();
    });

    // Add item row
    document.getElementById('add-item-row-btn')?.addEventListener('click', () => {
      const defaultProd = products[0];
      lineItems.push({
        productId: defaultProd.id,
        variantId: (defaultProd.variants && defaultProd.variants.length > 0) ? defaultProd.variants[0].id : null,
        quantityOrdered: 5,
        unitCost: getProductDefaultCost(defaultProd)
      });
      renderModal();
    });

    // Remove row
    document.querySelectorAll('[data-remove-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-remove-item'), 10);
        if (lineItems.length <= 1) {
          toast.warning('Purchase order must have at least one line item');
          return;
        }
        lineItems.splice(idx, 1);
        renderModal();
      });
    });

    // Item field changes (product, variant, qty, cost)
    document.querySelectorAll('.po-product-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.getAttribute('data-item-idx'), 10);
        const newProdId = e.target.value;
        const prod = products.find(p => p.id === newProdId);
        if (!prod) return;

        lineItems[idx].productId = prod.id;
        lineItems[idx].variantId = (prod.variants && prod.variants.length > 0) ? prod.variants[0].id : null;
        lineItems[idx].unitCost = getProductDefaultCost(prod, lineItems[idx].variantId);
        renderModal();
      });
    });

    document.querySelectorAll('.po-variant-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const idx = parseInt(e.target.getAttribute('data-item-idx'), 10);
        const variantId = e.target.value;
        lineItems[idx].variantId = variantId;
        const prod = products.find(p => p.id === lineItems[idx].productId);
        if (prod) {
          lineItems[idx].unitCost = getProductDefaultCost(prod, variantId);
        }
        renderModal();
      });
    });

    document.querySelectorAll('.po-qty-input').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = parseInt(e.target.getAttribute('data-item-idx'), 10);
        lineItems[idx].quantityOrdered = Math.max(1, parseInt(e.target.value, 10) || 1);
        renderModal();
      });
    });

    document.querySelectorAll('.po-cost-input').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = parseInt(e.target.getAttribute('data-item-idx'), 10);
        lineItems[idx].unitCost = Math.max(0, parseFloat(e.target.value) || 0);
        renderModal();
      });
    });

    // Cancel
    document.getElementById('cancel-po-btn')?.addEventListener('click', () => {
      closeBoliModal();
    });

    // Submit PO
    document.getElementById('submit-po-btn')?.addEventListener('click', async () => {
      if (!selectedSupplierId) {
        toast.error('Please select a supplier / vendor');
        return;
      }

      if (lineItems.length === 0) {
        toast.error('Please add at least one line item');
        return;
      }

      const poData = {
        poNumber: poNumber.trim() || `PO-${Date.now().toString().slice(-6)}`,
        supplierId: selectedSupplierId,
        expectedDate: expectedDate ? new Date(expectedDate).toISOString() : null,
        tax: Number(taxRate) || 0,
        notes: notes.trim(),
        items: lineItems.map(it => ({
          productId: it.productId,
          variantId: it.variantId || null,
          quantityOrdered: Number(it.quantityOrdered) || 1,
          unitCost: Number(it.unitCost) || 0
        }))
      };

      try {
        await store.addPurchaseOrder(poData);
        toast.success(`Purchase order ${poData.poNumber} created successfully!`);
        closeBoliModal();
        if (typeof onSave === 'function') {
          onSave();
        }
      } catch (err) {
        console.error('[PurchaseOrderModal] Error creating PO:', err);
        toast.error('Failed to create purchase order');
      }
    });
  }

  renderModal();
}
