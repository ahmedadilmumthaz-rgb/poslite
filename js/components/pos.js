// BoliFlow POS — Register Screen (Migrated)
// Uses BoliDesign System components. Cashier spends 90% of time here.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { toast } from '../toast.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { BoliInput } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { cardClasses } from '../../src/core/theme.js';
import { BoliProductCard } from '../../src/modules/pos/product-card.js';
import { BoliCategoryPill, BoliCategoryPillRow } from '../../src/modules/pos/category-pill.js';
import { BoliPaymentMethodGrid } from '../../src/modules/pos/payment-method.js';
import { BoliOrderSummary, BoliDiscountPicker, BoliOrderModeIndicator } from '../../src/modules/pos/order-summary.js';
import { BoliCustomerSelector, BoliCustomerPhone } from '../../src/modules/pos/customer-selector.js';
import { holdOrders, BoliHoldOrdersPanel } from '../../src/modules/pos/hold-orders.js';
import { openSplitPaymentModal } from '../../src/modules/pos/split-payment.js';
import { openTableSelectorModal } from '../../src/modules/pos/table-selector.js';
import { openTimeclockModal, openSyncDiagnosticsModal } from '../../src/modules/pos/index.js';
import { openAggregatorModal } from '../../src/modules/pos/aggregator-modal.js';
import { openCardSettlementModal } from '../../src/modules/pos/card-settlement-modal.js';
import { openComboModal } from '../../src/modules/pos/combo-modal.js';
import { openScaleModal } from '../../src/modules/pos/scale-modal.js';
import { syncEngine } from '../sync-engine.js';
import { initBarcodeScanner, openManualBarcodeModal } from '../utils/scanner.js';

initBarcodeScanner();

let activeCategoryId = 'cat-all';
let searchQuery = '';
let showHoldPanel = false;

export function renderPosComponent(container) {
  const categories = [
    ...store.categories,
    { id: 'cat-combos', name: 'Meal Deals', icon: 'sparkles', badgeColor: 'bg-purple-100 text-purple-800' }
  ];
  const products = store.products;
  const combos = store.getComboDeals ? store.getComboDeals() : [];
  const cartItems = store.cart.items;
  const activeOrderType = store.cart.orderType || 'TAKEOUT';
  const symbol = store.settings.currencySymbol || '$';
  const activeAggOrdersCount = (store.getAggregatorOrders ? store.getAggregatorOrders() : []).filter(o => o.status !== 'PICKED_UP' && o.status !== 'CANCELLED').length;

  // Filter products or combos
  let productsGridHtml = '';

  if (activeCategoryId === 'cat-combos') {
    const filteredCombos = combos.filter(c => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q);
    });

    productsGridHtml = filteredCombos.length > 0 ? filteredCombos.map(combo => `
      <div
        data-combo-card-id="${combo.id}"
        class="bg-white rounded-3xl p-3 shadow-sm border border-purple-100 flex flex-col justify-between hover:shadow-lg hover:-translate-y-0.5 transition duration-200 group cursor-pointer"
      >
        <div>
          <div class="relative h-44 w-full rounded-2xl overflow-hidden bg-purple-50 mb-3">
            <img
              src="${combo.image}"
              alt="${combo.name}"
              class="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              loading="lazy"
              onerror="this.src='https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80'"
            />
            <div class="absolute top-2 left-2 bg-purple-600/90 backdrop-blur-sm text-white text-[10px] font-black px-2.5 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
              <span>✨ ${combo.badge || 'Combo Deal'}</span>
            </div>
            ${combo.savingsEstimate ? `
              <div class="absolute top-2 right-2 bg-emerald-600/90 backdrop-blur-sm text-white text-[10px] font-black px-2.5 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
                <span>Save ~${formatCurrency(combo.savingsEstimate, symbol)}</span>
              </div>
            ` : ''}
          </div>

          <h3 class="font-bold text-slate-900 text-base leading-snug line-clamp-1 group-hover:text-purple-700 transition">
            ${combo.name}
          </h3>
          <p class="text-xs text-slate-400 mt-1 line-clamp-2 min-h-[32px] leading-relaxed">
            ${combo.description}
          </p>
        </div>

        <div class="flex flex-col gap-2 mt-4 pt-2 border-t border-purple-50">
          <div class="flex items-baseline gap-1">
            <span class="text-lg font-extrabold text-purple-700">
              ${formatCurrency(combo.comboPrice, symbol)}
            </span>
            <span class="text-xs font-medium text-slate-400">
              / bundle
            </span>
          </div>

          <button
            data-combo-card-id="${combo.id}"
            class="flex-1 min-w-0 h-10 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
            title="Customize & Build Combo"
          >
            <span>Build Combo ✨</span>
          </button>
        </div>
      </div>
    `).join('') : `
      <div class="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-100 p-8">
        <div class="w-16 h-16 bg-purple-50 text-purple-600 rounded-full flex items-center justify-center mx-auto text-2xl mb-3">✨</div>
        <h3 class="font-bold text-slate-800 text-lg">No meal combos found</h3>
        <p class="text-slate-400 text-sm mt-1">Try clearing your search query.</p>
      </div>
    `;
  } else {
    const filteredProducts = products.filter(p => {
      if (!p.active) return false;
      if (activeCategoryId === 'cat-signature') {
        if (!p.isSignature) return false;
      } else if (activeCategoryId !== 'cat-all' && p.categoryId !== activeCategoryId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchDesc = (p.description || '').toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }
      return true;
    });

    productsGridHtml = filteredProducts.length > 0 ? filteredProducts.map(product => {
      const cartCount = cartItems
        .filter(i => i.productId === product.id)
        .reduce((sum, i) => sum + i.qty, 0);
      const modGroups = getProductModifierGroups(product);
      const customizable = modGroups.length > 0;
      const hasRequiredModifiers = modGroups.some(g => g.required || (Number(g.minSelections) > 0));
      return BoliProductCard({ product, currencySymbol: symbol, cartCount, customizable, hasRequiredModifiers });
    }).join('') : `
      <div class="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-100 p-8">
        <div class="w-16 h-16 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto text-2xl mb-3">🔍</div>
        <h3 class="font-bold text-slate-800 text-lg">No products found</h3>
        <p class="text-slate-400 text-sm mt-1">Try adjusting your search query or category selection.</p>
      </div>
    `;
  }

  // Category pills
  const categoryPillsHtml = BoliCategoryPillRow({ categories, activeId: activeCategoryId });

  // Hold orders panel
  const holdPanelHtml = showHoldPanel ? BoliHoldOrdersPanel({
    onRecall: (order) => {
      // Restore held order to cart
      store.cart.items = order.items;
      store.cart.orderType = order.orderType;
      store.cart.customerId = order.customerId;
      store.cart.customerPhone = order.customerPhone;
      store.cart.discountType = order.discountType;
      store.cart.discountValue = order.discountValue;
      store.saveCart();
      showHoldPanel = false;
      renderPosComponent(container);
    },
    onDelete: () => {
      renderPosComponent(container);
    }
  }) : '';

  // Preserve scroll position: add-to-cart/search re-render replace the scroll
  // container, which would otherwise snap the POS back to the top.
  const prevScrollTop = container.querySelector('.pos-scroll-region')?.scrollTop || 0;

  container.innerHTML = `
    <section class="pos-scroll-region flex-1 flex flex-col p-6 overflow-y-auto bg-slate-50/50">
      <!-- TOPBAR HEADER -->
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Express Menu Register</h1>
          <p class="text-slate-400 text-sm mt-0.5">Select menu items and customize milk, syrups, & prep options</p>
        </div>

        <!-- SEARCH -->
        <div class="flex items-center gap-3 w-full md:w-auto">
          <div class="relative flex-1 md:w-80">
            <svg class="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
            <input 
              id="pos-search-input"
              type="text" 
              value="${searchQuery}" 
              placeholder="Search coffee, croissants..." 
              class="w-full h-12 rounded-2xl bg-white border border-slate-200/80 pl-11 pr-4 text-slate-800 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 shadow-sm transition"
            />
            ${searchQuery ? `
              <button id="clear-search-btn" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs bg-slate-100 hover:bg-slate-200 w-5 h-5 rounded-full flex items-center justify-center">✕</button>
            ` : ''}
          </div>

          <!-- Barcode Scanner Button -->
          <button 
            id="open-barcode-modal-btn"
            class="h-12 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Scan or Enter Barcode / SKU"
          >
            <span>🏷️</span>
            <span class="hidden sm:inline">Scan</span>
          </button>

          <!-- Customer Display (CFD) Launcher -->
          <button 
            id="open-cfd-btn"
            class="h-12 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Launch Customer Facing Display (Dual Screen)"
          >
            <span>🖥️</span>
            <span class="hidden sm:inline">Display</span>
          </button>

          <!-- Customer Self-Service Touch Kiosk Launcher -->
          <button 
            id="open-kiosk-btn"
            class="h-12 px-3.5 rounded-2xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-orange-800 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Launch Customer Self-Service Touch Kiosk (Fullscreen Mode)"
          >
            <span>📱</span>
            <span class="hidden sm:inline">Kiosk</span>
          </button>

          <!-- Staff Timeclock Button -->
          <button 
            id="open-pos-timeclock-btn"
            class="h-12 px-3.5 rounded-2xl border border-amber-200 bg-amber-50/60 hover:bg-amber-100 text-amber-800 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Staff Clock-In / Out & Attendance"
          >
            <span>⏱️</span>
            <span class="hidden sm:inline">Timeclock</span>
          </button>

          <!-- Cloud Sync Diagnostics Button -->
          <button 
            id="open-sync-diag-btn"
            class="h-12 px-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Cloud Sync Diagnostics & Network Health"
          >
            <span class="w-2.5 h-2.5 rounded-full ${syncEngine.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}"></span>
            <span class="hidden sm:inline">Sync</span>
          </button>

          <!-- Delivery Hub Button -->
          <button 
            id="open-aggregator-hub-btn"
            class="h-12 px-3.5 rounded-2xl border ${activeAggOrdersCount > 0 ? 'border-orange-300 bg-orange-50 text-orange-800' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'} font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="Multi-Channel Delivery Aggregators (UberEats, DoorDash, Deliveroo)"
          >
            <span>🛵</span>
            <span class="hidden sm:inline">Delivery</span>
            ${activeAggOrdersCount > 0 ? `<span class="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-orange-600 text-white animate-pulse">${activeAggOrdersCount}</span>` : ''}
          </button>

          <!-- Card Settlement Button -->
          <button 
            id="open-pos-card-settlement-btn"
            class="h-12 px-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-900 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm shrink-0"
            title="EFTPOS / Card Terminal Batch Settlement"
          >
            <span>💳</span>
            <span class="hidden sm:inline">EFTPOS</span>
          </button>

          <!-- Hold Orders Button -->
          <button 
            id="toggle-hold-panel-btn"
            class="h-12 px-4 rounded-2xl border font-bold text-xs flex items-center gap-2 transition ${
              showHoldPanel 
                ? 'bg-amber-50 border-amber-300 text-amber-700' 
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }"
          >
            <span>📋</span>
            <span>Held (${holdOrders.getCount()})</span>
          </button>
        </div>
      </div>

      <!-- ORDER TYPE TOGGLE BAR -->
      <div class="mt-4 flex flex-wrap items-center gap-3 ${cardClasses.base} p-2">
        <span class="text-xs font-extrabold text-slate-400 uppercase tracking-wider px-3">Order Mode:</span>
        <div class="flex-1 flex gap-2">
          ${orderTypesHtml}
        </div>
        ${store.cart.orderType === 'DINE_IN' ? `
          <button
            id="pos-select-table-btn"
            class="h-9 px-3.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm ${
              store.cart.tableName
                ? 'bg-orange-50 border-orange-300 text-orange-700 hover:bg-orange-100'
                : 'bg-white border-dashed border-slate-300 text-slate-600 hover:border-orange-400 hover:text-orange-600'
            }"
            title="Choose Dine-in Table"
          >
            <span>🍽️</span>
            <span>${store.cart.tableName || 'Select Table'}</span>
            ${store.cart.tableName ? '<span id="pos-clear-table-pill" class="text-[10px] text-orange-500 hover:text-red-500 font-bold ml-1">✕</span>' : ''}
          </button>
        ` : ''}
      </div>

      <!-- CATEGORY PILLS -->
      <div class="mt-5">
        ${categoryPillsHtml}
      </div>

      <!-- MAIN CONTENT AREA: Products + Hold Panel -->
      <div class="flex gap-5 mt-5">
        <!-- Product Grid -->
        <div class="flex-1">
          <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 pb-20 lg:pb-12">
            ${productsGridHtml}
          </div>
        </div>

        <!-- Hold Orders Panel (slide-in) -->
        ${showHoldPanel ? `
          <div class="w-80 shrink-0 ${cardClasses.base} overflow-y-auto max-h-[600px]">
            ${holdPanelHtml}
          </div>
        ` : ''}
      </div>

      <!-- FLOATING MOBILE CART BAR -->
      ${cartItems.length > 0 ? `
        <div class="lg:hidden fixed bottom-4 left-4 right-4 z-40 bg-slate-900 text-white rounded-3xl p-4 shadow-2xl flex items-center justify-between border border-slate-800">
          <div class="flex items-center gap-3">
            <span class="w-9 h-9 rounded-2xl bg-orange-500 flex items-center justify-center font-black text-sm text-white shadow-lg shadow-orange-500/30">
              ${cartItems.reduce((s, i) => s + i.qty, 0)}
            </span>
            <div>
              <div class="font-extrabold text-sm text-white">${formatCurrency(store.getCartCalculations().grandTotal, symbol)}</div>
              <div class="text-[10px] text-slate-400 font-bold">${cartItems.length} item(s) selected</div>
            </div>
          </div>
          <button id="mobile-toggle-cart-btn" class="h-11 px-5 rounded-2xl bg-orange-500 hover:bg-orange-600 active:scale-95 text-white font-extrabold text-xs transition flex items-center gap-2 shadow-lg shadow-orange-500/25">
            <span>View Order 🛒</span>
          </button>
        </div>
      ` : ''}
    </section>
  `;

  // Restore scroll position on the fresh scroll container.
  const scrollRegion = container.querySelector('.pos-scroll-region');
  if (scrollRegion) scrollRegion.scrollTop = prevScrollTop;

  // === Event Listeners ===

  document.getElementById('mobile-toggle-cart-btn')?.addEventListener('click', () => {
    const cartContainer = document.getElementById('cart-sidebar-container');
    if (cartContainer) {
      cartContainer.style.display = cartContainer.style.display === 'none' ? 'block' : 'none';
    }
  });

  // Search input
  document.getElementById('pos-search-input')?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderPosComponent(container);
    const input = document.getElementById('pos-search-input');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });

  document.getElementById('clear-search-btn')?.addEventListener('click', () => {
    searchQuery = '';
    renderPosComponent(container);
  });

  // Order type buttons
  container.querySelectorAll('[data-order-type-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const ot = btn.getAttribute('data-order-type-btn');
      store.setOrderType(ot);
      bus.emit(EVENTS.CART_UPDATED, { orderType: ot });
    });
  });

  // Category pills
  container.querySelectorAll('[data-category-pill-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategoryId = btn.getAttribute('data-category-pill-id');
      renderPosComponent(container);
    });
  });

  // Quick add button
  container.querySelectorAll('[data-quick-add-product-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const productId = btn.getAttribute('data-quick-add-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product && product.isWeighted) {
        openScaleModal(product, { onAdded: () => renderPosComponent(container) });
        return;
      }
      if (product) {
        const modGroups = getProductModifierGroups(product);
        if (modGroups.some(g => g.required || (Number(g.minSelections) > 0))) {
          openModifierModal(product);
          return;
        }
      }
      const ok = store.addToCart(productId, 1);
      if (!ok) {
        toast.error(`${product?.name || 'Item'} is out of stock`);
        return;
      }
      bus.emit(EVENTS.ITEM_ADDED, { productId });
    });
  });

  // Digital Scale Modal for weighted items
  container.querySelectorAll('[data-scale-product-id]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const productId = el.getAttribute('data-scale-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product) openScaleModal(product, { onAdded: () => renderPosComponent(container) });
    });
  });

  // Combo Deal Modal Builder
  container.querySelectorAll('[data-combo-card-id]').forEach(el => {
    el.addEventListener('click', () => {
      const comboId = el.getAttribute('data-combo-card-id');
      const combo = (store.getComboDeals ? store.getComboDeals() : []).find(c => c.id === comboId);
      if (combo) openComboModal(combo, { onAdded: () => renderPosComponent(container) });
    });
  });

  // Table selector button
  document.getElementById('pos-select-table-btn')?.addEventListener('click', (e) => {
    if (e.target.id === 'pos-clear-table-pill') {
      e.stopPropagation();
      store.clearCartTable();
      renderPosComponent(container);
      return;
    }
    openTableSelectorModal({
      onSelect: () => renderPosComponent(container)
    });
  });

  // Variant selector modal button / card click
  container.querySelectorAll('[data-variant-product-id]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const productId = el.getAttribute('data-variant-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product) openVariantModal(product);
    });
  });

  // Product card / customize button
  container.querySelectorAll('[data-customize-product-id]').forEach(el => {
    el.addEventListener('click', () => {
      const productId = el.getAttribute('data-customize-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product) openModifierModal(product);
    });
  });

  // Barcode scanner modal button
  document.getElementById('open-barcode-modal-btn')?.addEventListener('click', () => {
    openManualBarcodeModal();
  });

  // Customer Facing Display (CFD) Launcher
  document.getElementById('open-cfd-btn')?.addEventListener('click', () => {
    window.open('cfd.html', 'boliflow_cfd', 'width=1024,height=768');
    store.broadcastCFDCart();
    toast.success('Customer Facing Display opened in new window!');
  });

  // Customer Self-Service Touch Kiosk Launcher
  document.getElementById('open-kiosk-btn')?.addEventListener('click', () => {
    window.open('kiosk.html', 'boliflow_kiosk', 'width=1200,height=900');
    toast.success('Self-Service Touch Kiosk opened in new window!');
  });

  // Staff Timeclock button
  document.getElementById('open-pos-timeclock-btn')?.addEventListener('click', () => {
    openTimeclockModal();
  });

  // Cloud Sync Diagnostics button
  document.getElementById('open-sync-diag-btn')?.addEventListener('click', () => {
    openSyncDiagnosticsModal();
  });

  // Delivery Aggregator Hub button
  document.getElementById('open-aggregator-hub-btn')?.addEventListener('click', () => {
    openAggregatorModal();
  });

  // EFTPOS / Card Terminal Settlement button
  document.getElementById('open-pos-card-settlement-btn')?.addEventListener('click', () => {
    openCardSettlementModal();
  });

  // Hold panel toggle
  document.getElementById('toggle-hold-panel-btn')?.addEventListener('click', () => {
    showHoldPanel = !showHoldPanel;
    renderPosComponent(container);
  });
}

function openVariantModal(product) {
  const symbol = store.settings.currencySymbol || '$';
  const variants = product.variants || [];
  const hasModifiers = product.modifierGroupIds && product.modifierGroupIds.length > 0;

  const content = `
    <div class="space-y-4">
      <div class="flex items-center gap-3 pb-3 border-b border-slate-100">
        <img src="${product.image}" alt="${product.name}" class="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0" />
        <div>
          <h3 class="text-base font-extrabold text-slate-900">${product.name}</h3>
          <p class="text-xs text-slate-500 mt-0.5">${product.description || 'Choose variant / size option'}</p>
        </div>
      </div>

      <div class="space-y-2 max-h-72 overflow-y-auto">
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Available Sizes & Variants</label>
        <div class="grid grid-cols-1 gap-2">
          ${variants.map(v => {
            const outOfStock = product.trackStock && v.stock != null && Number(v.stock) <= 0;
            const stockBadge = product.trackStock && v.stock != null
              ? (outOfStock
                ? '<span class="text-[10px] text-red-500 font-bold">Out of stock</span>'
                : `<span class="text-[10px] text-emerald-600 font-bold">${v.stock} in stock</span>`)
              : '';

            return `
              <button
                data-select-variant-id="${v.id}"
                ${outOfStock ? 'disabled' : ''}
                class="p-3.5 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${
                  outOfStock
                    ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed opacity-60'
                    : 'border-slate-200 hover:border-orange-500 hover:bg-orange-50/50 bg-white text-slate-800 shadow-sm'
                }"
              >
                <div>
                  <div class="font-extrabold text-sm text-slate-900">${v.name}</div>
                  <div class="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                    ${v.sku ? `<span>SKU: ${v.sku}</span>` : ''}
                    ${stockBadge}
                  </div>
                </div>
                <div class="text-right">
                  <div class="text-base font-black text-orange-600">
                    ${formatCurrency(Number(v.price) || product.price, symbol)}
                  </div>
                  <div class="text-[10px] text-slate-400 font-bold">
                    ${hasModifiers ? 'Next: Customize ➔' : '+ Add to Order'}
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  openBoliModal({
    id: 'variant-selector-modal',
    title: `Select Size — ${product.name}`,
    content,
    size: 'sm'
  });

  document.querySelectorAll('[data-select-variant-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const variantId = btn.getAttribute('data-select-variant-id');
      closeBoliModal();

      if (hasModifiers) {
        openModifierModal(product, variantId);
      } else {
        const ok = store.addToCart(product.id, 1, variantId);
        if (!ok) {
          toast.error(`${product.name} is out of stock`);
          return;
        }
        const v = (product.variants || []).find(item => item.id === variantId);
        toast.success(`Added ${product.name} (${v?.name || ''})`);
        bus.emit(EVENTS.ITEM_ADDED, { productId: product.id, variantId });
      }
    });
  });
}

function getProductModifierGroups(product) {
  const allModifierGroups = store.modifierGroups || [];
  if (!product.modifierGroupIds || product.modifierGroupIds.length === 0) return [];
  return allModifierGroups.filter(g => product.modifierGroupIds.includes(g.id));
}

function openModifierModal(product, variantId = null) {
  const symbol = store.settings.currencySymbol || '$';
  // Only show the modifier groups assigned to this product
  const modifierGroups = getProductModifierGroups(product);
  const selectedModifiersMap = new Map();
  let prepNotesText = '';

  // Pre-populate any defaultSelected options
  modifierGroups.forEach(group => {
    (group.options || []).forEach(opt => {
      if (opt.defaultSelected) {
        selectedModifiersMap.set(opt.id, {
          id: opt.id,
          name: opt.name,
          price: parseFloat(opt.price) || 0,
          groupId: group.id
        });
      }
    });
  });

  let basePrice = product.price;
  let variant = null;
  if (variantId && Array.isArray(product.variants)) {
    variant = product.variants.find(v => v.id === variantId) || null;
    if (variant && variant.price !== undefined && variant.price !== null) {
      basePrice = Number(variant.price);
    }
  }

  function renderModalContent() {
    const notesInput = document.getElementById('prep-notes-input');
    if (notesInput) prepNotesText = notesInput.value;

    let extraTotal = 0;
    selectedModifiersMap.forEach(mod => { extraTotal += mod.price; });
    const finalPrice = Math.round((basePrice + extraTotal) * 100) / 100;

    const modifiersHtml = modifierGroups.map(group => {
      const minSel = Number(group.minSelections) || (group.required ? 1 : 0);
      const maxSel = Number(group.maxSelections) || (group.type === 'single' ? 1 : 99);
      const groupSelectedCount = group.options.filter(o => selectedModifiersMap.has(o.id)).length;
      const isRequired = minSel > 0;
      const isSatisfied = groupSelectedCount >= minSel && groupSelectedCount <= maxSel;

      const badgeHtml = isRequired
        ? (groupSelectedCount < minSel
          ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-100 text-red-700 border border-red-200">Required (Pick ${minSel})</span>`
          : `<span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">✓ Picked ${groupSelectedCount}/${maxSel > 10 ? 'unlimited' : maxSel}</span>`)
        : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">Optional (${maxSel > 10 ? 'Multi' : `Up to ${maxSel}`})</span>`;

      return `
        <div class="p-3.5 rounded-2xl ${!isSatisfied && isRequired ? 'bg-red-50/40 border border-red-200' : 'bg-slate-50/50 border border-slate-200/80'} space-y-2.5">
          <div class="flex items-center justify-between">
            <label class="block text-xs font-black text-slate-800 uppercase tracking-wider">${group.name}</label>
            ${badgeHtml}
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${group.options.map(opt => {
              const isSelected = selectedModifiersMap.has(opt.id);
              const isMaxReached = !isSelected && group.type !== 'single' && groupSelectedCount >= maxSel;
              return `
                <button 
                  type="button"
                  data-mod-group-type="${group.type}"
                  data-mod-group-id="${group.id}"
                  data-mod-id="${opt.id}"
                  data-mod-name="${opt.name}"
                  data-mod-price="${opt.price}"
                  data-max-reached="${isMaxReached ? 'true' : 'false'}"
                  class="p-3 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${
                    isSelected 
                      ? 'border-orange-500 bg-orange-500 text-white font-extrabold shadow-sm' 
                      : isMaxReached
                        ? 'border-slate-200 bg-slate-100/70 text-slate-400 opacity-60 cursor-not-allowed'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50/30'
                  }"
                >
                  <span class="text-xs font-bold">${opt.name}</span>
                  <span class="text-[11px] font-extrabold ${isSelected ? 'text-white' : opt.price > 0 ? 'text-orange-600' : 'text-slate-400'}">
                    ${opt.price > 0 ? `+${symbol}${Number(opt.price).toFixed(2)}` : 'Free'}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    const content = `
      <div class="flex items-center gap-3 pb-4 border-b border-slate-100">
        <img src="${product.image}" alt="${product.name}" class="w-12 h-12 rounded-xl object-cover border border-slate-200" />
        <div>
          <h3 class="text-lg font-bold text-slate-900">${product.name} ${variant ? `<span class="text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 ml-1">🏷️ ${variant.name}</span>` : ''}</h3>
          <p class="text-xs text-orange-600 font-extrabold">Base Price: ${formatCurrency(basePrice, symbol)}</p>
        </div>
      </div>
      <div class="py-4 space-y-4 max-h-[55vh] overflow-y-auto pr-1">
        ${modifiersHtml}
        <div class="p-3.5 rounded-2xl bg-slate-50/50 border border-slate-200/80">
          <label class="block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5">Custom Barista / Kitchen Notes</label>
          <input 
            id="prep-notes-input" 
            type="text" 
            value="${prepNotesText}"
            placeholder="e.g. Extra hot, double cup, splash of oat milk..."
            class="w-full h-11 rounded-xl border border-slate-200 px-3 text-xs bg-white focus:border-orange-500 focus:outline-none"
          />
        </div>
      </div>
    `;

    const footer = `
      <div class="flex items-center justify-between gap-4 w-full">
        <div>
          <span class="block text-[10px] text-slate-400 uppercase font-bold">Total Unit Price</span>
          <span class="text-2xl font-black text-slate-900">${formatCurrency(finalPrice, symbol)}</span>
        </div>
        ${BoliButton({ id: 'confirm-add-modifiers-btn', label: 'Add to Order', icon: 'Add', variant: 'primary' })}
      </div>
    `;

    openBoliModalWithFooter({
      id: 'modifier-modal',
      title: 'Customize Item Options',
      content,
      footer,
      size: 'md'
    });

    attachModifierListeners();
  }

  function attachModifierListeners() {
    const notesInput = document.getElementById('prep-notes-input');
    if (notesInput) {
      notesInput.addEventListener('input', (e) => { prepNotesText = e.target.value; });
    }

    document.querySelectorAll('[data-mod-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const isMaxReached = btn.getAttribute('data-max-reached') === 'true';
        const modId = btn.getAttribute('data-mod-id');
        const modName = btn.getAttribute('data-mod-name');
        const modPrice = parseFloat(btn.getAttribute('data-mod-price')) || 0;
        const groupType = btn.getAttribute('data-mod-group-type');
        const groupId = btn.getAttribute('data-mod-group-id');
        const group = store.modifierGroups.find(g => g.id === groupId);

        if (groupType === 'single') {
          if (group) group.options.forEach(o => selectedModifiersMap.delete(o.id));
          selectedModifiersMap.set(modId, { id: modId, name: modName, price: modPrice, groupId });
        } else {
          if (selectedModifiersMap.has(modId)) {
            selectedModifiersMap.delete(modId);
          } else {
            if (isMaxReached) {
              const maxSel = Number(group?.maxSelections) || 99;
              toast.warn(`Maximum ${maxSel} selections allowed for "${group?.name || 'this group'}"`);
              return;
            }
            selectedModifiersMap.set(modId, { id: modId, name: modName, price: modPrice, groupId });
          }
        }

        renderModalContent();
      });
    });

    document.getElementById('confirm-add-modifiers-btn')?.addEventListener('click', () => {
      // Validate all required groups
      for (const group of modifierGroups) {
        const minSel = Number(group.minSelections) || (group.required ? 1 : 0);
        const count = group.options.filter(o => selectedModifiersMap.has(o.id)).length;
        if (count < minSel) {
          toast.warn(`Please select at least ${minSel} option(s) for "${group.name}".`);
          return;
        }
      }

      const selectedMods = Array.from(selectedModifiersMap.values());
      const currentNotes = document.getElementById('prep-notes-input')?.value || prepNotesText;
      const ok = store.addItemWithModifiers(product.id, selectedMods, currentNotes, 1, variantId);
      if (!ok) {
        toast.error(`${product.name} is out of stock`);
        return;
      }
      bus.emit(EVENTS.ITEM_ADDED, { productId: product.id, modifiers: selectedMods, variantId });
      closeBoliModal();
    });
  }

  renderModalContent();
}
