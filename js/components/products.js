// BoliFlow POS — Products Catalog (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliInput, BoliSelect, BoliTextarea } from '../../src/ui/input.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { openWastageModal } from '../../src/modules/pos/wastage-modal.js';
import { openSupplierModal } from '../../src/modules/pos/supplier-modal.js';
import { openPurchaseOrderModal } from '../../src/modules/pos/purchase-order-modal.js';
import { openStockTransferModal } from '../../src/modules/pos/stock-transfer-modal.js';
import { openBarcodeLabelModal } from '../utils/printer.js';
import { toast } from '../toast.js';
import { api } from '../api-client.js';

const PRESET_IMAGES = [
  'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80'
];

let currentProductTab = 'catalog'; // 'catalog' | 'purchase_orders' | 'suppliers' | 'transfers'

export function renderProductsComponent(container) {
  const products = store.products || [];
  const categories = store.categories || [];
  const suppliers = store.suppliers || [];
  const purchaseOrders = store.purchaseOrders || [];
  const stockTransfers = store.stockTransfers || [];
  const symbol = store.settings.currencySymbol || '$';

  const trackedProducts = products.filter(p => p.trackStock);
  const lowStockCount = trackedProducts.filter(p => {
    const stock = Number(p.stock) || 0;
    const threshold = p.lowStockThreshold != null ? Number(p.lowStockThreshold) : 0;
    return stock <= 0 || (threshold > 0 && stock <= threshold);
  }).length;

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <!-- Top Navigation Tabs -->
      <div class="flex items-center gap-2 border-b border-slate-200 mb-6 pb-3">
        <button id="tab-catalog-btn" class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentProductTab === 'catalog'
            ? 'bg-orange-500 text-white shadow-sm'
            : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
        }">
          <span>📦</span>
          <span>Catalog &amp; Menu (${products.length})</span>
        </button>

        <button id="tab-po-btn" class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentProductTab === 'purchase_orders'
            ? 'bg-orange-500 text-white shadow-sm'
            : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
        }">
          <span>📋</span>
          <span>Purchase Orders (${purchaseOrders.length})</span>
        </button>

        <button id="tab-suppliers-btn" class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentProductTab === 'suppliers'
            ? 'bg-orange-500 text-white shadow-sm'
            : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
        }">
          <span>🚚</span>
          <span>Vendors &amp; Suppliers (${suppliers.length})</span>
        </button>

        <button id="tab-transfers-btn" class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentProductTab === 'transfers'
            ? 'bg-orange-500 text-white shadow-sm'
            : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
        }">
          <span>🔄</span>
          <span>Stock Transfers (${stockTransfers.length})</span>
        </button>
      </div>

      <!-- Tab Content Area -->
      <div id="product-tab-content">
        ${renderCurrentTabContent()}
      </div>
    </div>
  `;

  // Attach Tab Switchers
  document.getElementById('tab-catalog-btn')?.addEventListener('click', () => {
    currentProductTab = 'catalog';
    renderProductsComponent(container);
  });
  document.getElementById('tab-po-btn')?.addEventListener('click', () => {
    currentProductTab = 'purchase_orders';
    renderProductsComponent(container);
  });
  document.getElementById('tab-suppliers-btn')?.addEventListener('click', () => {
    currentProductTab = 'suppliers';
    renderProductsComponent(container);
  });
  document.getElementById('tab-transfers-btn')?.addEventListener('click', () => {
    currentProductTab = 'transfers';
    renderProductsComponent(container);
  });

  // Attach listeners for the active tab view
  attachTabListeners();

  function renderCurrentTabContent() {
    if (currentProductTab === 'purchase_orders') {
      return renderPurchaseOrdersTabHtml();
    }
    if (currentProductTab === 'suppliers') {
      return renderSuppliersTabHtml();
    }
    if (currentProductTab === 'transfers') {
      return renderStockTransfersTabHtml();
    }
    return renderCatalogTabHtml();
  }

  // --- CATALOG TAB ---
  function renderCatalogTabHtml() {
    const columns = [
      { key: 'product', label: 'Product' },
      { key: 'category', label: 'Category' },
      { key: 'price', label: 'Price / Unit' },
      { key: 'stock', label: 'Stock' },
      { key: 'status', label: 'Status' },
      { key: 'actions', label: 'Actions', align: 'right' }
    ];

    const renderRow = (product) => {
      const category = categories.find(c => c.id === product.categoryId) || { name: 'Uncategorized' };
      return BoliTableRow({
        cells: [
          { html: `
            <div class="flex items-center gap-3">
              <img src="${product.image}" alt="${product.name}" class="w-12 h-12 rounded-xl object-cover border border-slate-200"
                onerror="this.src='${PRESET_IMAGES[0]}'" />
              <div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-bold text-slate-900 text-sm">${product.name}</span>
                  ${(product.isIngredient || product.categoryId === 'cat-ingredients') ? `
                    <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">🌿 Raw Ingredient</span>
                  ` : ''}
                  ${(product.variants && product.variants.length > 0) ? `
                    <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-100">${product.variants.length} sizes</span>
                  ` : ''}
                  ${(product.recipe && product.recipe.length > 0) ? `
                    <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-100">🧪 ${product.recipe.length} ing.</span>
                  ` : ''}
                  ${product.prepStation ? `
                    <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-black ${
                      product.prepStation === 'BARISTA' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                      product.prepStation === 'BAKERY' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                      product.prepStation === 'GRILL' ? 'bg-orange-50 text-orange-700 border border-orange-100' :
                      product.prepStation === 'PIZZA' ? 'bg-red-50 text-red-700 border border-red-100' :
                      'bg-slate-100 text-slate-700 border border-slate-200'
                    }">${
                      product.prepStation === 'BARISTA' ? '☕ Barista' :
                      product.prepStation === 'BAKERY' ? '🥐 Bakery' :
                      product.prepStation === 'GRILL' ? '🔥 Grill' :
                      product.prepStation === 'PIZZA' ? '🍕 Pizza' :
                      '🍳 Kitchen'
                    }</span>
                  ` : ''}
                </div>
                <div class="text-xs text-slate-400 max-w-xs truncate">${product.description || 'No description'}</div>
              </div>
            </div>
          `},
          { html: `<span class="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">${category.name}</span>` },
          { html: `
            <div>
              <span class="font-extrabold text-orange-600 text-sm">
                ${(product.variants && product.variants.length > 0)
                  ? `<span class="text-xs font-semibold text-slate-400 mr-0.5">from</span>${formatCurrency(Math.min(...product.variants.map(v => Number(v.price) || 0)), symbol)}`
                  : formatCurrency(product.price, symbol)}
              </span>
              <span class="text-[11px] text-slate-400 font-normal">/ ${product.unit || '1 pc'}</span>
              ${(() => {
                if (product.recipe && product.recipe.length > 0) {
                  const cogs = store.calculateRecipeCogs ? store.calculateRecipeCogs(product) : 0;
                  const price = Number(product.price) || 0;
                  const margin = price > 0 ? Math.round(((price - cogs) / price) * 100) : 0;
                  return `
                    <div class="text-[10px] text-slate-500 font-semibold mt-0.5">
                      <span class="text-purple-700 font-bold">COGS: ${formatCurrency(cogs, symbol)}</span>
                      <span class="${margin >= 65 ? 'text-emerald-700 font-extrabold' : 'text-amber-700 font-bold'}">(${margin}% margin)</span>
                    </div>
                  `;
                }
                return '';
              })()}
            </div>
          `},
          { html: stockCellHtml(product) },
          { html: BoliBadge({ 
            label: product.active ? 'Active' : 'Inactive', 
            variant: product.active ? 'success' : 'neutral',
            icon: product.active ? '●' : ''
          })},
          { align: 'right', html: `
            <div class="flex items-center justify-end gap-1.5">
              <button data-label-product-id="${product.id}" class="px-2.5 py-1.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-bold transition cursor-pointer" title="Print Barcode Shelf / Bakery Label">🏷️</button>
              <button data-waste-product-id="${product.id}" class="px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition cursor-pointer" title="Log Spoilage / Wastage Write-Off">🗑️</button>
              <button data-edit-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer">Edit</button>
              <button data-delete-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-semibold transition cursor-pointer">Delete</button>
            </div>
          `}
        ]
      });
    };

    return `
      <div>
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Products Catalog</h1>
            <p class="text-slate-400 text-sm mt-0.5">Manage menu items, variants, BOM recipes &amp; inventory</p>
          </div>
          <div class="flex items-center gap-2">
            ${lowStockCount > 0 ? BoliBadge({ label: `${lowStockCount} low-stock item${lowStockCount === 1 ? '' : 's'}`, variant: lowStockCount > 0 ? 'warning' : 'success' }) : ''}
            <button id="print-labels-header-btn" class="h-10 px-3.5 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-xs" title="Batch Barcode Label Generator">
              <span>🏷️</span>
              <span>Barcode Labels</span>
            </button>
            <button id="log-wastage-header-btn" class="h-10 px-3.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-xs" title="Log Spoilage / Wastage Write-Off">
              <span>🗑️</span>
              <span>Log Wastage</span>
            </button>
            ${BoliButton({ id: 'add-product-btn', label: 'Add New Product', variant: 'primary', icon: '+' })}
          </div>
        </div>

        ${BoliTable({ 
          id: 'products-table',
          columns, 
          rows: products, 
          renderRow,
          emptyMessage: 'No products yet. Add your first product!',
          emptyIcon: '📦'
        })}
      </div>
    `;
  }

  // --- PURCHASE ORDERS TAB ---
  function renderPurchaseOrdersTabHtml() {
    const pendingPOs = purchaseOrders.filter(po => po.status === 'ORDERED').length;
    const receivedPOs = purchaseOrders.filter(po => po.status === 'RECEIVED').length;
    const totalValue = purchaseOrders.reduce((sum, po) => sum + (po.total || 0), 0);

    const poColumns = [
      { key: 'poNumber', label: 'PO Number & Date' },
      { key: 'supplier', label: 'Supplier / Vendor' },
      { key: 'expected', label: 'Expected By' },
      { key: 'items', label: 'Items & Qty' },
      { key: 'total', label: 'Order Total' },
      { key: 'status', label: 'Status' },
      { key: 'actions', label: 'Intake Actions', align: 'right' }
    ];

    const renderPoRow = (po) => {
      const supplier = suppliers.find(s => s.id === po.supplierId) || { name: 'Direct Vendor' };
      const isReceived = po.status === 'RECEIVED';
      const orderDateFormatted = po.orderDate ? new Date(po.orderDate).toLocaleDateString() : 'N/A';
      const expectedDateFormatted = po.expectedDate ? new Date(po.expectedDate).toLocaleDateString() : 'Immediate';
      const totalUnits = (po.items || []).reduce((sum, it) => sum + (Number(it.quantityOrdered) || 0), 0);

      return BoliTableRow({
        cells: [
          { html: `
            <div>
              <span class="font-mono font-black text-slate-900 text-sm">${po.poNumber}</span>
              <div class="text-[11px] text-slate-400 font-semibold mt-0.5">Ordered: ${orderDateFormatted}</div>
            </div>
          `},
          { html: `
            <div>
              <span class="font-bold text-slate-800 text-xs">${supplier.name}</span>
              ${supplier.phone ? `<div class="text-[11px] text-slate-400">${supplier.phone}</div>` : ''}
            </div>
          `},
          { html: `
            <span class="text-xs font-semibold text-slate-600">${expectedDateFormatted}</span>
          `},
          { html: `
            <div>
              <span class="font-extrabold text-xs text-slate-800">${po.items?.length || 0} product(s)</span>
              <div class="text-[11px] text-slate-400">${totalUnits} total units</div>
            </div>
          `},
          { html: `
            <span class="font-extrabold text-orange-600 text-sm">
              ${formatCurrency(po.total || 0, symbol)}
            </span>
          `},
          { html: BoliBadge({
            label: isReceived ? 'RECEIVED' : 'PENDING ORDER',
            variant: isReceived ? 'success' : 'warning',
            icon: isReceived ? '✔' : '⏳'
          })},
          { align: 'right', html: `
            <div class="flex items-center justify-end gap-1.5">
              ${!isReceived ? `
                <button
                  data-receive-po-id="${po.id}"
                  data-po-num="${po.poNumber}"
                  data-po-total="${po.total}"
                  class="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                  title="Receive shipment, replenish live stock, and auto-log expense"
                >
                  <span>📥</span>
                  <span>Receive</span>
                </button>
              ` : `
                <span class="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                  Restocked
                </span>
              `}
              <button
                data-delete-po-id="${po.id}"
                data-po-num="${po.poNumber}"
                class="px-2.5 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-bold transition cursor-pointer"
                title="Delete Purchase Order"
              >
                ✕
              </button>
            </div>
          `}
        ]
      });
    };

    return `
      <div>
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Purchase Orders &amp; Inward Intake</h1>
            <p class="text-slate-400 text-sm mt-0.5">Order inventory from vendors, receive shipments, and auto-log operational expenses</p>
          </div>
          <div class="flex items-center gap-2">
            ${BoliButton({ id: 'create-po-header-btn', label: 'Create Purchase Order', variant: 'primary', icon: '📋' })}
          </div>
        </div>

        <!-- Quick Metrics -->
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Orders</div>
            <div class="text-2xl font-black text-slate-900 mt-1">${purchaseOrders.length}</div>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-amber-600 uppercase tracking-wider">Pending Delivery</div>
            <div class="text-2xl font-black text-amber-600 mt-1">${pendingPOs}</div>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-emerald-600 uppercase tracking-wider">Received &amp; Stocked</div>
            <div class="text-2xl font-black text-emerald-600 mt-1">${receivedPOs}</div>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-orange-600 uppercase tracking-wider">Total Value</div>
            <div class="text-2xl font-black text-orange-600 mt-1">${formatCurrency(totalValue, symbol)}</div>
          </div>
        </div>

        ${BoliTable({
          id: 'purchase-orders-table',
          columns: poColumns,
          rows: purchaseOrders,
          renderRow: renderPoRow,
          emptyMessage: 'No purchase orders yet. Click "Create Purchase Order" to replenish stock!',
          emptyIcon: '📋'
        })}
      </div>
    `;
  }

  // --- SUPPLIERS TAB ---
  function renderSuppliersTabHtml() {
    const suppColumns = [
      { key: 'name', label: 'Supplier / Vendor' },
      { key: 'contact', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'address', label: 'Warehouse / Address' },
      { key: 'actions', label: 'Actions', align: 'right' }
    ];

    const renderSuppRow = (supp) => {
      return BoliTableRow({
        cells: [
          { html: `
            <div>
              <span class="font-extrabold text-slate-900 text-sm">${supp.name}</span>
              ${supp.notes ? `<div class="text-[11px] text-slate-400 max-w-xs truncate">${supp.notes}</div>` : ''}
            </div>
          `},
          { html: `<span class="text-xs font-semibold text-slate-700">${supp.contactPerson || '—'}</span>` },
          { html: `<span class="text-xs font-semibold text-slate-600">${supp.phone || '—'}</span>` },
          { html: `<span class="text-xs font-semibold text-slate-600">${supp.email || '—'}</span>` },
          { html: `<span class="text-xs text-slate-500 max-w-xs truncate block">${supp.address || '—'}</span>` },
          { align: 'right', html: `
            <div class="flex items-center justify-end gap-1.5">
              <button
                data-po-supplier-id="${supp.id}"
                class="px-2.5 py-1.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold transition cursor-pointer"
                title="Create Purchase Order for this supplier"
              >
                + PO
              </button>
              <button
                data-edit-supplier-id="${supp.id}"
                class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                Edit
              </button>
              <button
                data-delete-supplier-id="${supp.id}"
                data-supp-name="${supp.name}"
                class="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-semibold transition cursor-pointer"
              >
                Delete
              </button>
            </div>
          `}
        ]
      });
    };

    return `
      <div>
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Wholesale Suppliers &amp; Vendors</h1>
            <p class="text-slate-400 text-sm mt-0.5">Manage supply partners, ingredient distributors, and wholesale order contracts</p>
          </div>
          <div class="flex items-center gap-2">
            ${BoliButton({ id: 'add-supplier-header-btn', label: 'Add Supplier', variant: 'primary', icon: '🚚' })}
          </div>
        </div>

        ${BoliTable({
          id: 'suppliers-table',
          columns: suppColumns,
          rows: suppliers,
          renderRow: renderSuppRow,
          emptyMessage: 'No suppliers registered yet. Click "Add Supplier" to record your vendors!',
          emptyIcon: '🚚'
        })}
      </div>
    `;
  }

  // --- STOCK TRANSFERS TAB ---
  function renderStockTransfersTabHtml() {
    const stockTransfers = store.stockTransfers || [];
    const outlets = store.outlets || [];
    const pendingTransfers = stockTransfers.filter(t => t.status === 'DRAFT' || t.status === 'DISPATCHED').length;
    const receivedTransfers = stockTransfers.filter(t => t.status === 'RECEIVED').length;

    const trColumns = [
      { key: 'transferNumber', label: 'Transfer # & Date' },
      { key: 'route', label: 'Transfer Route' },
      { key: 'items', label: 'Items & Units' },
      { key: 'notes', label: 'Notes / Waybill' },
      { key: 'status', label: 'Status' },
      { key: 'actions', label: 'Actions', align: 'right' }
    ];

    const renderTrRow = (tr) => {
      const source = outlets.find(o => o.id === tr.sourceOutletId) || { name: 'Warehouse / Central' };
      const target = outlets.find(o => o.id === tr.targetOutletId) || { name: 'Branch Outlet' };
      const isReceived = tr.status === 'RECEIVED';
      const isDispatched = tr.status === 'DISPATCHED';
      const createdFormatted = tr.createdAt ? new Date(tr.createdAt).toLocaleDateString() : 'N/A';
      const totalUnits = (tr.items || []).reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

      return BoliTableRow({
        cells: [
          { html: `
            <div>
              <span class="font-mono font-black text-slate-900 text-sm">${tr.transferNumber}</span>
              <div class="text-[11px] text-slate-400 font-semibold mt-0.5">Created: ${createdFormatted}</div>
            </div>
          `},
          { html: `
            <div class="space-y-0.5 text-xs">
              <div class="font-bold text-slate-700 flex items-center gap-1.5">
                <span class="text-slate-400 text-[10px] uppercase font-bold">From:</span>
                <span>${source.name}</span>
              </div>
              <div class="font-extrabold text-orange-600 flex items-center gap-1.5">
                <span class="text-orange-400 text-[10px] uppercase font-bold">To:</span>
                <span>${target.name}</span>
              </div>
            </div>
          `},
          { html: `
            <div>
              <span class="font-extrabold text-xs text-slate-800">${tr.items?.length || 0} product line(s)</span>
              <div class="text-[11px] text-slate-400 font-bold">${totalUnits} total units transferred</div>
            </div>
          `},
          { html: `
            <span class="text-xs text-slate-500 max-w-xs truncate block">${tr.notes || '—'}</span>
          `},
          { html: BoliBadge({
            label: isReceived ? 'RECEIVED' : isDispatched ? 'IN TRANSIT' : 'DRAFT',
            variant: isReceived ? 'success' : isDispatched ? 'warning' : 'neutral',
            icon: isReceived ? '✔' : isDispatched ? '🚚' : '📝'
          })},
          { align: 'right', html: `
            <div class="flex items-center justify-end gap-1.5">
              ${!isReceived && !isDispatched ? `
                <button
                  data-dispatch-tr-id="${tr.id}"
                  data-tr-num="${tr.transferNumber}"
                  class="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition cursor-pointer"
                  title="Dispatch transfer into transit"
                >
                  🚚 Dispatch
                </button>
              ` : ''}
              ${!isReceived ? `
                <button
                  data-receive-tr-id="${tr.id}"
                  data-tr-num="${tr.transferNumber}"
                  class="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                  title="Receive transfer at destination and increment inventory"
                >
                  <span>📥</span>
                  <span>Receive</span>
                </button>
              ` : `
                <span class="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                  Transferred
                </span>
              `}
              <button
                data-delete-tr-id="${tr.id}"
                data-tr-num="${tr.transferNumber}"
                class="px-2.5 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-bold transition cursor-pointer"
                title="Delete Stock Transfer"
              >
                ✕
              </button>
            </div>
          `}
        ]
      });
    };

    return `
      <div>
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Inter-Store Stock Transfers</h1>
            <p class="text-slate-400 text-sm mt-0.5">Requisition and transfer stock between central warehouse, roasteries, and branch outlets</p>
          </div>
          <div class="flex items-center gap-2">
            ${BoliButton({ id: 'create-transfer-header-btn', label: 'New Stock Transfer', variant: 'primary', icon: '🔄' })}
          </div>
        </div>

        <!-- Metrics -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Requisitions</div>
            <div class="text-2xl font-black text-slate-900 mt-1">${stockTransfers.length}</div>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-amber-600 uppercase tracking-wider">In Transit / Pending</div>
            <div class="text-2xl font-black text-amber-600 mt-1">${pendingTransfers}</div>
          </div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div class="text-xs font-bold text-emerald-600 uppercase tracking-wider">Completed Transfers</div>
            <div class="text-2xl font-black text-emerald-600 mt-1">${receivedTransfers}</div>
          </div>
        </div>

        ${BoliTable({
          id: 'stock-transfers-table',
          columns: trColumns,
          rows: stockTransfers,
          renderRow: renderTrRow,
          emptyMessage: 'No stock transfers yet. Click "New Stock Transfer" to requisition stock between stores!',
          emptyIcon: '🔄'
        })}
      </div>
    `;
  }

  // --- LISTENERS ---
  function attachTabListeners() {
    if (currentProductTab === 'catalog') {
      document.getElementById('print-labels-header-btn')?.addEventListener('click', () => {
        openBarcodeLabelModal(products);
      });

      document.getElementById('log-wastage-header-btn')?.addEventListener('click', () => {
        openWastageModal();
      });

      document.getElementById('add-product-btn')?.addEventListener('click', () => {
        openProductModal();
      });

      container.querySelectorAll('[data-label-product-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const productId = btn.getAttribute('data-label-product-id');
          const product = store.products.find(p => p.id === productId);
          if (product) openBarcodeLabelModal(product);
        });
      });

      container.querySelectorAll('[data-waste-product-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const productId = btn.getAttribute('data-waste-product-id');
          openWastageModal({ defaultProductId: productId });
        });
      });

      container.querySelectorAll('[data-edit-product-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const productId = btn.getAttribute('data-edit-product-id');
          const product = store.products.find(p => p.id === productId);
          if (product) openProductModal(product);
        });
      });

      container.querySelectorAll('[data-delete-product-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const productId = btn.getAttribute('data-delete-product-id');
          if (confirm('Are you sure you want to delete this product?')) {
            store.deleteProduct(productId);
            bus.emit(EVENTS.PRODUCT_DELETED, { productId });
            renderProductsComponent(container);
          }
        });
      });
    } else if (currentProductTab === 'purchase_orders') {
      document.getElementById('create-po-header-btn')?.addEventListener('click', () => {
        openPurchaseOrderModal({
          onSave: () => renderProductsComponent(container)
        });
      });

      // Receive shipment
      container.querySelectorAll('[data-receive-po-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const poId = btn.getAttribute('data-receive-po-id');
          const poNum = btn.getAttribute('data-po-num');
          const poTotal = btn.getAttribute('data-po-total');

          const proceed = confirm(
            `Receive shipment for ${poNum}?\n\n` +
            `This will automatically:\n` +
            `1. Restock and increment live inventory counts\n` +
            `2. Log an operational expense of ${formatCurrency(poTotal, symbol)} under Ingredients/Supplies\n` +
            `3. Mark PO as RECEIVED`
          );

          if (proceed) {
            try {
              await store.receivePurchaseOrder(poId);
              toast.success(`Received ${poNum}. Inventory replenished & expense logged!`);
              renderProductsComponent(container);
            } catch (err) {
              console.error('[ReceivePO] Error:', err);
              toast.error(err.message || 'Failed to receive purchase order');
            }
          }
        });
      });

      // Delete PO
      container.querySelectorAll('[data-delete-po-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const poId = btn.getAttribute('data-delete-po-id');
          const poNum = btn.getAttribute('data-po-num');
          if (confirm(`Are you sure you want to delete Purchase Order ${poNum}?`)) {
            await store.deletePurchaseOrder(poId);
            toast.info(`Deleted Purchase Order ${poNum}`);
            renderProductsComponent(container);
          }
        });
      });
    } else if (currentProductTab === 'suppliers') {
      document.getElementById('add-supplier-header-btn')?.addEventListener('click', () => {
        openSupplierModal(null, () => renderProductsComponent(container));
      });

      // Create PO for supplier
      container.querySelectorAll('[data-po-supplier-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const suppId = btn.getAttribute('data-po-supplier-id');
          openPurchaseOrderModal({
            defaultSupplierId: suppId,
            onSave: () => renderProductsComponent(container)
          });
        });
      });

      // Edit supplier
      container.querySelectorAll('[data-edit-supplier-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const suppId = btn.getAttribute('data-edit-supplier-id');
          const supp = (store.suppliers || []).find(s => s.id === suppId);
          if (supp) {
            openSupplierModal(supp, () => renderProductsComponent(container));
          }
        });
      });

      // Delete supplier
      container.querySelectorAll('[data-delete-supplier-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const suppId = btn.getAttribute('data-delete-supplier-id');
          const name = btn.getAttribute('data-supp-name');
          if (confirm(`Are you sure you want to delete supplier "${name}"?`)) {
            await store.deleteSupplier(suppId);
            toast.info(`Deleted supplier "${name}"`);
            renderProductsComponent(container);
          }
        });
      });
    } else if (currentProductTab === 'transfers') {
      document.getElementById('create-transfer-header-btn')?.addEventListener('click', () => {
        openStockTransferModal({
          onSave: () => renderProductsComponent(container)
        });
      });

      // Dispatch transfer
      container.querySelectorAll('[data-dispatch-tr-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const trId = btn.getAttribute('data-dispatch-tr-id');
          const trNum = btn.getAttribute('data-tr-num');
          try {
            await store.dispatchStockTransfer(trId);
            toast.info(`Transfer ${trNum} marked as IN TRANSIT`);
            renderProductsComponent(container);
          } catch (err) {
            toast.error(err.message || 'Failed to dispatch transfer');
          }
        });
      });

      // Receive transfer
      container.querySelectorAll('[data-receive-tr-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const trId = btn.getAttribute('data-receive-tr-id');
          const trNum = btn.getAttribute('data-tr-num');
          const proceed = confirm(`Receive stock transfer ${trNum} at this outlet?\n\nThis will increment live inventory counts for all received transfer items.`);
          if (proceed) {
            try {
              await store.receiveStockTransfer(trId);
              toast.success(`Received ${trNum}. Inventory replenished at destination!`);
              renderProductsComponent(container);
            } catch (err) {
              toast.error(err.message || 'Failed to receive transfer');
            }
          }
        });
      });

      // Delete transfer
      container.querySelectorAll('[data-delete-tr-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const trId = btn.getAttribute('data-delete-tr-id');
          const trNum = btn.getAttribute('data-tr-num');
          if (confirm(`Are you sure you want to delete transfer requisition ${trNum}?`)) {
            await store.deleteStockTransfer(trId);
            toast.info(`Deleted transfer ${trNum}`);
            renderProductsComponent(container);
          }
        });
      });
    }
  }
}

function stockCellHtml(product) {
  if (product.recipe && Array.isArray(product.recipe) && product.recipe.length > 0) {
    const portions = store.calculatePortionsAvailable ? store.calculatePortionsAvailable(product.id) : null;
    if (portions !== null) {
      if (portions <= 0) {
        return BoliBadge({ label: '0 portions (ingredients out)', variant: 'danger', icon: '✖' });
      }
      if (portions <= 5) {
        return BoliBadge({ label: `${portions} portions left · low raw stock`, variant: 'warning', icon: '⚠' });
      }
      return BoliBadge({ label: `🥣 ${portions} portions (BOM)`, variant: 'success', icon: '●' });
    }
  }

  if (!product.trackStock) {
    return `<span class="inline-block px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-100 text-slate-400 text-[11px] font-semibold">🍳 made-to-order</span>`;
  }
  const stock = Number(product.stock) || 0;
  const threshold = product.lowStockThreshold != null ? Number(product.lowStockThreshold) : 0;
  if (stock <= 0) {
    return BoliBadge({ label: 'Out of stock', variant: 'danger', icon: '✖' });
  }
  if (threshold > 0 && stock <= threshold) {
    return BoliBadge({ label: `${stock} left · restock soon`, variant: 'warning', icon: '⚠' });
  }
  return BoliBadge({ label: `${stock} in stock`, variant: 'success', icon: '●' });
}

function openProductModal(productToEdit = null) {
  const categories = store.categories;
  const isEditing = !!productToEdit;

  async function handleImageUpload(file) {
    const placeholder = document.getElementById('prod-img-upload-placeholder');
    const preview = document.getElementById('prod-img-upload-preview');
    const progress = document.getElementById('prod-img-upload-progress');
    const previewImg = document.getElementById('prod-img-preview-img');
    const previewName = document.getElementById('prod-img-preview-name');

    placeholder?.classList.add('hidden');
    progress?.classList.remove('hidden');

    try {
      const result = await api.uploadImage(file);
      selectedImage = result.url;
      const imgInput = document.getElementById('prod-img-input');
      if (imgInput) imgInput.value = result.url;

      progress?.classList.add('hidden');
      preview?.classList.remove('hidden');
      if (previewImg) previewImg.src = result.url;
      if (previewName) previewName.textContent = file.name;
    } catch (err) {
      console.warn('[Product] Direct upload failed, reading locally:', err);
      // Fallback: Read as data URL
      const reader = new FileReader();
      reader.onload = (e) => {
        selectedImage = e.target.result;
        const imgInput = document.getElementById('prod-img-input');
        if (imgInput) imgInput.value = e.target.result;
        progress?.classList.add('hidden');
        preview?.classList.remove('hidden');
        if (previewImg) previewImg.src = e.target.result;
        if (previewName) previewName.textContent = file.name;
      };
      reader.readAsDataURL(file);
    }
  }
  let selectedImage = productToEdit ? productToEdit.image : PRESET_IMAGES[0];
  let currentVariants = productToEdit?.variants && Array.isArray(productToEdit.variants)
    ? JSON.parse(JSON.stringify(productToEdit.variants))
    : [];
  let currentRecipe = productToEdit?.recipe && Array.isArray(productToEdit.recipe)
    ? JSON.parse(JSON.stringify(productToEdit.recipe))
    : [];

  const categoryOptions = categories.map(c => ({ value: c.id, label: c.name }));

  const content = `
    <form id="product-form" class="space-y-4">
      ${BoliInput({ id: 'prod-name-input', label: 'Product Name', placeholder: 'e.g. Chocolate Croissant', value: productToEdit?.name || '', required: true })}
      
      <div class="grid grid-cols-2 gap-3">
        ${BoliSelect({ id: 'prod-category-select', label: 'Category', options: categoryOptions, selectedValue: productToEdit?.categoryId || '' })}
        ${BoliInput({ id: 'prod-price-input', label: 'Price', type: 'number', placeholder: '12.98', value: productToEdit?.price || '' })}
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'prod-sku-input', label: 'SKU', placeholder: 'e.g. ESP-001', value: productToEdit?.sku || '' })}
        ${BoliSelect({ 
          id: 'prod-prep-station-select', 
          label: 'Prep Station (KDS Routing)', 
          options: [
            { value: 'KITCHEN', label: '🍳 Hot Kitchen' },
            { value: 'BARISTA', label: '☕ Barista & Drinks' },
            { value: 'BAKERY', label: '🥐 Bakery & Pastry' },
            { value: 'GRILL', label: '🔥 Grill Station' },
            { value: 'PIZZA', label: '🍕 Pizza Oven' }
          ], 
          selectedValue: productToEdit?.prepStation || 'KITCHEN' 
        })}
      </div>

      <div class="grid grid-cols-2 gap-3 items-center">
        ${BoliInput({ id: 'prod-unit-input', label: 'Unit / Serving', placeholder: 'e.g. 3 pcs, 1 cup', value: productToEdit?.unit || '1 pc' })}
        <div class="flex items-center pt-5">
          <label class="flex items-center gap-2 cursor-pointer select-none">
            <input id="prod-signature-checkbox" type="checkbox" ${productToEdit?.isSignature ? 'checked' : ''} class="w-5 h-5 rounded text-orange-500 focus:ring-orange-500" />
            <span class="text-xs font-bold text-slate-700">✨ Signature Item</span>
          </label>
        </div>
      </div>

      <div class="rounded-2xl border border-slate-200 p-4 space-y-3">
        <label class="flex items-start gap-3 cursor-pointer select-none">
          <input id="prod-track-stock-checkbox" type="checkbox" ${productToEdit?.trackStock ? 'checked' : ''} class="mt-0.5 w-5 h-5 rounded text-orange-500 focus:ring-orange-500" />
          <span>
            <span class="text-sm font-bold text-slate-800">📦 Track inventory (manage stock)</span>
            <span class="block text-[11px] text-slate-400 mt-0.5">On for packaged items you buy &amp; sell by unit (canned drinks, water bottles, sachets). Leave off for dishes &amp; drinks made to order.</span>
          </span>
        </label>
        <div id="stock-fields-wrap" class="grid grid-cols-2 gap-3 ${productToEdit?.trackStock ? '' : 'hidden'}">
          ${BoliInput({ id: 'prod-stock-input', label: 'Current Stock', placeholder: 'e.g. 24', type: 'number', min: '0', step: '1', value: productToEdit?.trackStock && productToEdit.stock != null ? String(productToEdit.stock) : '' })}
          ${BoliInput({ id: 'prod-stock-threshold-input', label: 'Low-Stock Alert At (optional)', placeholder: 'e.g. 6', type: 'number', min: '0', step: '1', value: productToEdit?.lowStockThreshold != null ? String(productToEdit.lowStockThreshold) : '' })}
        </div>
      </div>

      <!-- Product Variants Matrix Section -->
      <div class="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-xs font-extrabold text-slate-800 uppercase tracking-wider block">Product Variants (Matrix)</span>
            <span class="text-[11px] text-slate-400">Add size/flavor options with independent prices, SKUs, and stock.</span>
          </div>
          <button id="add-variant-row-btn" type="button" class="h-8 px-3 rounded-xl bg-slate-900 hover:bg-orange-500 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1 shadow-sm">
            <span>+ Add Variant</span>
          </button>
        </div>

        <div id="variants-list-container" class="space-y-2">
          <!-- Rendered dynamically -->
        </div>
      </div>

      <!-- Composite Recipe / Bill of Materials (BOM) Section -->
      <div class="rounded-2xl border border-slate-200 p-4 space-y-3 bg-amber-50/30">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-xs font-extrabold text-slate-800 uppercase tracking-wider block">🧪 Composite Recipe / Bill of Materials (BOM)</span>
            <span class="text-[11px] text-slate-400">Link raw ingredients/stock items deducted automatically when this product is sold.</span>
          </div>
          <button id="add-recipe-row-btn" type="button" class="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1 shadow-sm">
            <span>+ Add Ingredient</span>
          </button>
        </div>

        <div id="recipe-list-container" class="space-y-2">
          <!-- Rendered dynamically -->
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Modifier Groups</label>
        <div class="grid grid-cols-2 gap-2">
          ${(store.modifierGroups || []).map(group => {
            const isChecked = (productToEdit?.modifierGroupIds || []).includes(group.id);
            return `
              <label class="flex items-center gap-2 cursor-pointer select-none p-2 rounded-xl border ${isChecked ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-white'} hover:bg-slate-50 transition">
                <input type="checkbox" value="${group.id}" ${isChecked ? 'checked' : ''} class="mod-group-checkbox w-4 h-4 rounded text-orange-500 focus:ring-orange-500" />
                <span class="text-xs font-semibold text-slate-700">${group.name}</span>
              </label>
            `;
          }).join('')}
        </div>
      </div>

      ${BoliTextarea({ id: 'prod-desc-input', label: 'Description', placeholder: 'Short description of the food or beverage...', value: productToEdit?.description || '' })}

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Product Image</label>
        <div id="prod-image-upload-zone" class="relative border-2 border-dashed border-slate-200 hover:border-orange-400 rounded-2xl p-4 text-center cursor-pointer transition mb-3">
          <input type="file" id="prod-img-file-input" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" />
          <div id="prod-img-upload-placeholder">
            <div class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl mb-2">📷</div>
            <p class="text-xs font-semibold text-slate-600">Click to upload or drag & drop</p>
            <p class="text-[10px] text-slate-400 mt-0.5">JPG, PNG, WebP, GIF — max 5MB</p>
          </div>
          <div id="prod-img-upload-preview" class="hidden">
            <img id="prod-img-preview-img" src="" alt="Preview" class="w-20 h-20 rounded-xl object-cover mx-auto border border-slate-200" />
            <p id="prod-img-preview-name" class="text-[10px] text-slate-500 mt-1 truncate max-w-[200px] mx-auto"></p>
            <button id="prod-img-remove-upload" class="mt-1 text-[10px] text-red-500 hover:text-red-700 font-bold">Remove</button>
          </div>
          <div id="prod-img-upload-progress" class="hidden">
            <div class="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            <p class="text-xs font-semibold text-orange-600">Uploading...</p>
          </div>
        </div>
        <div class="text-center text-[10px] text-slate-400 mb-2">— or enter URL —</div>
        ${BoliInput({ id: 'prod-img-input', label: '', placeholder: 'Paste custom image URL...', value: selectedImage })}
        <div class="grid grid-cols-4 gap-2 mt-2">
          ${PRESET_IMAGES.map(img => `
            <img 
              src="${img}" 
              data-preset-img="${img}"
              class="preset-img-thumb h-14 w-full rounded-xl object-cover cursor-pointer border-2 hover:opacity-90 transition ${img === selectedImage ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-slate-100'}"
            />
          `).join('')}
        </div>
      </div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-prod-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-prod-modal', label: isEditing ? 'Save Changes' : 'Create Product', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'product-modal',
    title: isEditing ? 'Edit Product' : 'Add New Product',
    content,
    footer,
    size: 'md'
  });

  // Image selection + upload
  setTimeout(() => {
    // Preset image clicks
    document.querySelectorAll('.preset-img-thumb').forEach(imgEl => {
      imgEl.addEventListener('click', () => {
        selectedImage = imgEl.getAttribute('data-preset-img');
        const input = document.getElementById('prod-img-input');
        if (input) input.value = selectedImage;
        document.querySelectorAll('.preset-img-thumb').forEach(el => el.classList.remove('border-orange-500', 'ring-2', 'ring-orange-500/20'));
        imgEl.classList.add('border-orange-500', 'ring-2', 'ring-orange-500/20');
        // Clear upload preview
        document.getElementById('prod-img-upload-preview')?.classList.add('hidden');
        document.getElementById('prod-img-upload-placeholder')?.classList.remove('hidden');
      });
    });

    // Inventory tracking toggle
    const trackStockCheckbox = document.getElementById('prod-track-stock-checkbox');
    const stockFieldsWrap = document.getElementById('stock-fields-wrap');
    if (trackStockCheckbox && stockFieldsWrap) {
      trackStockCheckbox.addEventListener('change', () => {
        stockFieldsWrap.classList.toggle('hidden', !trackStockCheckbox.checked);
      });
    }

    // File upload zone
    const uploadZone = document.getElementById('prod-image-upload-zone');
    const fileInput = document.getElementById('prod-img-file-input');
    if (uploadZone && fileInput) {
      uploadZone.addEventListener('click', () => fileInput.click());
      uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('border-orange-400', 'bg-orange-50/30'); });
      uploadZone.addEventListener('dragleave', () => { uploadZone.classList.remove('border-orange-400', 'bg-orange-50/30'); });
      uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('border-orange-400', 'bg-orange-50/30');
        const file = e.dataTransfer?.files?.[0];
        if (file) handleImageUpload(file);
      });
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleImageUpload(file);
      });
    }

    // Product Variants Dynamic Rows
    function renderVariantRows() {
      const vContainer = document.getElementById('variants-list-container');
      if (!vContainer) return;
      if (currentVariants.length === 0) {
        vContainer.innerHTML = `
          <div class="p-3 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-white/50">
            No variants configured. Product sells at single base price.
          </div>
        `;
        return;
      }

      vContainer.innerHTML = `
        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
          <div class="grid grid-cols-12 gap-2 text-[10px] font-extrabold text-slate-400 uppercase px-1">
            <span class="col-span-4">Option / Size</span>
            <span class="col-span-3">Price</span>
            <span class="col-span-2">SKU</span>
            <span class="col-span-2">Stock</span>
            <span class="col-span-1 text-center">✕</span>
          </div>
          ${currentVariants.map((v, idx) => `
            <div class="grid grid-cols-12 gap-2 items-center p-2 bg-white border border-slate-200 rounded-xl shadow-xs" data-variant-idx="${idx}">
              <div class="col-span-4">
                <input 
                  type="text" 
                  value="${v.name || ''}" 
                  placeholder="e.g. Large 16oz" 
                  data-var-field="name" 
                  data-var-idx="${idx}"
                  class="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-3">
                <input 
                  type="number" 
                  step="0.01" 
                  value="${v.price != null ? v.price : ''}" 
                  placeholder="Price" 
                  data-var-field="price" 
                  data-var-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-bold text-orange-600 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-2">
                <input 
                  type="text" 
                  value="${v.sku || ''}" 
                  placeholder="SKU" 
                  data-var-field="sku" 
                  data-var-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-2">
                <input 
                  type="number" 
                  value="${v.stock != null ? v.stock : ''}" 
                  placeholder="Qty" 
                  data-var-field="stock" 
                  data-var-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-1 text-center">
                <button 
                  type="button" 
                  data-remove-var-idx="${idx}" 
                  class="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-300 hover:text-red-500 flex items-center justify-center text-xs font-bold transition mx-auto cursor-pointer"
                  title="Remove Variant"
                >
                  ✕
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      // Attach row input listeners
      vContainer.querySelectorAll('[data-var-field]').forEach(input => {
        input.addEventListener('input', (e) => {
          const idx = parseInt(e.target.getAttribute('data-var-idx'), 10);
          const field = e.target.getAttribute('data-var-field');
          if (field === 'price') {
            currentVariants[idx].price = parseFloat(e.target.value) || 0;
          } else if (field === 'stock') {
            currentVariants[idx].stock = e.target.value !== '' ? parseInt(e.target.value, 10) : null;
          } else {
            currentVariants[idx][field] = e.target.value;
          }
        });
      });

      // Remove variant button
      vContainer.querySelectorAll('[data-remove-var-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-remove-var-idx'), 10);
          currentVariants.splice(idx, 1);
          renderVariantRows();
        });
      });
    }

    renderVariantRows();

    // Add variant row button
    document.getElementById('add-variant-row-btn')?.addEventListener('click', () => {
      const defaultName = currentVariants.length === 0 ? 'Regular' : currentVariants.length === 1 ? 'Large' : `Option ${currentVariants.length + 1}`;
      const defaultPrice = parseFloat(document.getElementById('prod-price-input')?.value) || 0;
      currentVariants.push({
        id: `var_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        name: defaultName,
        price: defaultPrice,
        sku: '',
        stock: null,
      });
      renderVariantRows();
    });

    // Composite Recipe (BOM) Dynamic Rows
    const ingredientCandidates = (store.products || []).filter(p => !productToEdit || p.id !== productToEdit.id);

    function renderRecipeRows() {
      const rContainer = document.getElementById('recipe-list-container');
      if (!rContainer) return;
      if (currentRecipe.length === 0) {
        rContainer.innerHTML = `
          <div class="p-3 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-white/50">
            No ingredients linked. Item does not consume composite inventory.
          </div>
        `;
        return;
      }

      rContainer.innerHTML = `
        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
          <div class="grid grid-cols-12 gap-2 text-[10px] font-extrabold text-slate-400 uppercase px-1">
            <span class="col-span-6">Ingredient / Raw Material</span>
            <span class="col-span-3">Qty Used</span>
            <span class="col-span-2">Unit</span>
            <span class="col-span-1 text-center">✕</span>
          </div>
          ${currentRecipe.map((r, idx) => `
            <div class="grid grid-cols-12 gap-2 items-center p-2 bg-white border border-slate-200 rounded-xl shadow-xs" data-recipe-row="${idx}">
              <div class="col-span-6">
                <select 
                  data-recipe-field="ingredientProductId" 
                  data-recipe-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:border-orange-500 focus:outline-none"
                >
                  <option value="">Select ingredient...</option>
                  ${ingredientCandidates.map(cand => `
                    <option value="${cand.id}" ${cand.id === r.ingredientProductId ? 'selected' : ''}>
                      ${cand.name} (${cand.trackStock ? (cand.stock != null ? cand.stock : 0) + ' ' + (cand.unit || 'in stock') : 'no stock tracking'})
                    </option>
                  `).join('')}
                </select>
              </div>
              <div class="col-span-3">
                <input 
                  type="number" 
                  step="any"
                  min="0.001"
                  value="${r.quantity != null ? r.quantity : '1'}" 
                  placeholder="1" 
                  data-recipe-field="quantity" 
                  data-recipe-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-bold text-amber-700 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-2">
                <input 
                  type="text" 
                  value="${r.unit || ''}" 
                  placeholder="e.g. g, ml" 
                  data-recipe-field="unit" 
                  data-recipe-idx="${idx}"
                  class="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div class="col-span-1 text-center">
                <button 
                  type="button" 
                  data-remove-recipe-idx="${idx}" 
                  class="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-300 hover:text-red-500 flex items-center justify-center text-xs font-bold transition mx-auto cursor-pointer"
                  title="Remove Ingredient"
                >
                  ✕
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      // Attach row listeners
      rContainer.querySelectorAll('[data-recipe-field]').forEach(el => {
        el.addEventListener('change', (e) => {
          const idx = parseInt(e.target.getAttribute('data-recipe-idx'), 10);
          const field = e.target.getAttribute('data-recipe-field');
          if (field === 'ingredientProductId') {
            const selectedId = e.target.value;
            const cand = ingredientCandidates.find(c => c.id === selectedId);
            currentRecipe[idx].ingredientProductId = selectedId;
            currentRecipe[idx].name = cand ? cand.name : '';
            if (cand && cand.unit && !currentRecipe[idx].unit) {
              currentRecipe[idx].unit = cand.unit;
            }
            renderRecipeRows();
          } else if (field === 'quantity') {
            currentRecipe[idx].quantity = parseFloat(e.target.value) || 0;
          } else if (field === 'unit') {
            currentRecipe[idx].unit = e.target.value;
          }
        });
        if (el.tagName === 'INPUT') {
          el.addEventListener('input', (e) => {
            const idx = parseInt(e.target.getAttribute('data-recipe-idx'), 10);
            const field = e.target.getAttribute('data-recipe-field');
            if (field === 'quantity') {
              currentRecipe[idx].quantity = parseFloat(e.target.value) || 0;
            } else if (field === 'unit') {
              currentRecipe[idx].unit = e.target.value;
            }
          });
        }
      });

      rContainer.querySelectorAll('[data-remove-recipe-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-remove-recipe-idx'), 10);
          currentRecipe.splice(idx, 1);
          renderRecipeRows();
        });
      });
    }

    renderRecipeRows();

    // Add recipe row button
    document.getElementById('add-recipe-row-btn')?.addEventListener('click', () => {
      const defaultCand = ingredientCandidates[0];
      currentRecipe.push({
        ingredientProductId: defaultCand?.id || '',
        name: defaultCand?.name || '',
        quantity: 1,
        unit: defaultCand?.unit || 'pc'
      });
      renderRecipeRows();
    });

    // Remove uploaded image
    document.getElementById('prod-img-remove-upload')?.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedImage = PRESET_IMAGES[0];
      document.getElementById('prod-img-input').value = selectedImage;
      document.getElementById('prod-img-upload-preview')?.classList.add('hidden');
      document.getElementById('prod-img-upload-placeholder')?.classList.remove('hidden');
      document.getElementById('prod-img-upload-progress')?.classList.add('hidden');
    });

    document.getElementById('cancel-prod-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-prod-modal')?.addEventListener('click', () => {
      const name = document.getElementById('prod-name-input').value;
      const categoryId = document.getElementById('prod-category-select').value;
      const price = parseFloat(document.getElementById('prod-price-input').value) || 0;
      const sku = document.getElementById('prod-sku-input').value;
      const prepStation = document.getElementById('prod-prep-station-select')?.value || 'KITCHEN';
      const unit = document.getElementById('prod-unit-input').value;
      const isSignature = document.getElementById('prod-signature-checkbox').checked;
      const description = document.getElementById('prod-desc-input').value;
      const image = document.getElementById('prod-img-input').value || PRESET_IMAGES[0];
      const modifierGroupIds = Array.from(document.querySelectorAll('.mod-group-checkbox:checked')).map(cb => cb.value);
      const trackStock = document.getElementById('prod-track-stock-checkbox')?.checked === true;
      const stock = trackStock
        ? (parseInt(document.getElementById('prod-stock-input')?.value, 10) || 0)
        : null;
      const lowStockThreshold = trackStock && document.getElementById('prod-stock-threshold-input')?.value !== ''
        ? (parseInt(document.getElementById('prod-stock-threshold-input').value, 10) || 0)
        : null;

      const validVariants = currentVariants
        .filter(v => (v.name || '').trim().length > 0)
        .map(v => ({
          id: v.id || `var_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          name: v.name.trim(),
          price: parseFloat(v.price) || 0,
          sku: (v.sku || '').trim() || undefined,
          stock: v.stock != null && v.stock !== '' ? Number(v.stock) : null,
        }));

      const validRecipe = currentRecipe
        .filter(r => r.ingredientProductId && (parseFloat(r.quantity) || 0) > 0)
        .map(r => {
          const matched = store.products?.find(p => p.id === r.ingredientProductId);
          return {
            ingredientProductId: r.ingredientProductId,
            name: matched ? matched.name : (r.name || 'Ingredient'),
            quantity: parseFloat(r.quantity) || 1,
            unit: (r.unit || matched?.unit || 'pc').trim(),
          };
        });

      const payload = {
        name, categoryId, price, sku, prepStation, unit, isSignature, description, image,
        modifierGroupIds, trackStock, stock, lowStockThreshold,
        variants: validVariants.length > 0 ? validVariants : null,
        recipe: validRecipe.length > 0 ? validRecipe : null,
      };

      if (isEditing) {
        store.updateProduct(productToEdit.id, payload);
        bus.emit(EVENTS.PRODUCT_UPDATED, { productId: productToEdit.id });
      } else {
        store.addProduct(payload);
        bus.emit(EVENTS.PRODUCT_ADDED, { name });
      }

      closeBoliModal();
      const mainContent = document.getElementById('main-content');
      if (mainContent) renderProductsComponent(mainContent);
    });
  }, 0);
}
