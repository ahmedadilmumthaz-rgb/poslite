// BoliFlow POS — Register Screen (Migrated)
// Uses BoliDesign System components. Cashier spends 90% of time here.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { BoliInput } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliProductCard } from '../../src/modules/pos/product-card.js';
import { BoliCategoryPill, BoliCategoryPillRow } from '../../src/modules/pos/category-pill.js';
import { BoliPaymentMethodGrid } from '../../src/modules/pos/payment-method.js';
import { BoliOrderSummary, BoliDiscountPicker, BoliOrderModeIndicator } from '../../src/modules/pos/order-summary.js';
import { BoliCustomerSelector, BoliCustomerPhone } from '../../src/modules/pos/customer-selector.js';
import { holdOrders, BoliHoldOrdersPanel } from '../../src/modules/pos/hold-orders.js';
import { openSplitPaymentModal } from '../../src/modules/pos/split-payment.js';

let activeCategoryId = 'cat-all';
let searchQuery = '';
let showHoldPanel = false;

export function renderPosComponent(container) {
  const categories = store.categories;
  const products = store.products;
  const cartItems = store.cart.items;
  const activeOrderType = store.cart.orderType || 'TAKEOUT';
  const symbol = store.settings.currencySymbol || '$';

  // Filter products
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

  // Category pills
  const categoryPillsHtml = BoliCategoryPillRow({ categories, activeId: activeCategoryId });

  // Order type buttons (using BoliDesign patterns)
  const orderTypes = [
    { id: 'TAKEOUT', label: '🛍️ Takeout / Express Pickup' },
    { id: 'DINE_IN', label: '🍽️ Counter / Dine-In' },
    { id: 'DELIVERY', label: '🛵 Delivery Partner' }
  ];

  const orderTypesHtml = orderTypes.map(ot => `
    <button 
      data-order-type-btn="${ot.id}"
      class="flex-1 h-12 rounded-2xl border flex items-center justify-center gap-2 text-xs font-bold transition ${
        activeOrderType === ot.id 
          ? 'bg-slate-900 text-white border-slate-900 shadow-md' 
          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
      }"
    >
      <span>${ot.label}</span>
    </button>
  `).join('');

  // Product grid using BoliDesign component
  const productsGridHtml = filteredProducts.length > 0 ? filteredProducts.map(product => {
    const cartCount = cartItems
      .filter(i => i.productId === product.id)
      .reduce((sum, i) => sum + i.qty, 0);
    const customizable = getProductModifierGroups(product).length > 0;
    return BoliProductCard({ product, currencySymbol: symbol, cartCount, customizable });
  }).join('') : `
    <div class="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-100 p-8">
      <div class="w-16 h-16 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto text-2xl mb-3">🔍</div>
      <h3 class="font-bold text-slate-800 text-lg">No products found</h3>
      <p class="text-slate-400 text-sm mt-1">Try adjusting your search query or category selection.</p>
    </div>
  `;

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

  container.innerHTML = `
    <section class="flex-1 flex flex-col p-6 overflow-y-auto bg-slate-50/50">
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
      <div class="mt-4 flex items-center gap-3 bg-white p-2 rounded-3xl border border-slate-100 shadow-sm">
        <span class="text-xs font-extrabold text-slate-400 uppercase tracking-wider px-3">Order Mode:</span>
        <div class="flex-1 flex gap-2">
          ${orderTypesHtml}
        </div>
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
          <div class="w-80 shrink-0 bg-white rounded-3xl border border-slate-100 shadow-sm overflow-y-auto max-h-[600px]">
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
      store.addToCart(productId, 1);
      bus.emit(EVENTS.ITEM_ADDED, { productId });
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

  // Hold panel toggle
  document.getElementById('toggle-hold-panel-btn')?.addEventListener('click', () => {
    showHoldPanel = !showHoldPanel;
    renderPosComponent(container);
  });
}

function getProductModifierGroups(product) {
  const allModifierGroups = store.modifierGroups || [];
  if (!product.modifierGroupIds || product.modifierGroupIds.length === 0) return [];
  return allModifierGroups.filter(g => product.modifierGroupIds.includes(g.id));
}

function openModifierModal(product) {
  const symbol = store.settings.currencySymbol || '$';
  // Only show the modifier groups assigned to this product
  const modifierGroups = getProductModifierGroups(product);
  const selectedModifiersMap = new Map();
  let prepNotesText = '';

  function renderModalContent() {
    let extraTotal = 0;
    selectedModifiersMap.forEach(mod => { extraTotal += mod.price; });
    const finalPrice = Math.round((product.price + extraTotal) * 100) / 100;

    const modifiersHtml = modifierGroups.map(group => `
      <div>
        <div class="flex items-center justify-between mb-2">
          <label class="block text-xs font-extrabold text-slate-800 uppercase tracking-wider">${group.name}</label>
          <span class="text-[10px] text-slate-400 font-semibold">${group.type === 'single' ? 'Select 1' : 'Optional Multi'}</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          ${group.options.map(opt => {
            const isSelected = selectedModifiersMap.has(opt.id);
            return `
              <button 
                data-mod-group-type="${group.type}"
                data-mod-group-id="${group.id}"
                data-mod-id="${opt.id}"
                data-mod-name="${opt.name}"
                data-mod-price="${opt.price}"
                class="p-3 rounded-2xl border text-left flex items-center justify-between transition ${
                  isSelected 
                    ? 'border-orange-500 bg-orange-50/60 text-orange-700 font-bold shadow-sm' 
                    : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50'
                }"
              >
                <span class="text-xs font-semibold">${opt.name}</span>
                <span class="text-[11px] ${opt.price > 0 ? 'text-orange-600 font-extrabold' : 'text-slate-400'}">
                  ${opt.price > 0 ? `+${symbol}${opt.price.toFixed(2)}` : 'Free'}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');

    const content = `
      <div class="flex items-center gap-3 pb-4 border-b border-slate-100">
        <img src="${product.image}" alt="${product.name}" class="w-12 h-12 rounded-xl object-cover border border-slate-200" />
        <div>
          <h3 class="text-lg font-bold text-slate-900">${product.name}</h3>
          <p class="text-xs text-orange-600 font-extrabold">Base Price: ${formatCurrency(product.price, symbol)}</p>
        </div>
      </div>
      <div class="py-4 space-y-5">
        ${modifiersHtml}
        <div>
          <label class="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1">Custom Barista / Kitchen Notes</label>
          <input 
            id="prep-notes-input" 
            type="text" 
            value="${prepNotesText}"
            placeholder="e.g. Extra hot, double cup, splash of oat milk..."
            class="w-full h-11 rounded-xl border border-slate-200 px-3 text-xs focus:border-orange-500 focus:outline-none"
          />
        </div>
      </div>
    `;

    const footer = `
      <div class="flex items-center justify-between gap-4">
        <div>
          <span class="block text-[10px] text-slate-400 uppercase font-bold">Total Unit Price</span>
          <span class="text-2xl font-black text-slate-900">${formatCurrency(finalPrice, symbol)}</span>
        </div>
        ${BoliButton({ id: 'confirm-add-modifiers-btn', label: 'Add to Order', icon: 'Add', variant: 'primary' })}
      </div>
    `;

    openBoliModal({
      id: 'modifier-modal',
      title: 'Customize Item',
      content,
      size: 'md'
    });

    // Add footer after modal opens
    setTimeout(() => {
      const modalBody = document.querySelector('#modifier-modal .overflow-y-auto');
      if (modalBody) {
        const footerDiv = document.createElement('div');
        footerDiv.className = 'px-6 py-4 border-t border-slate-100';
        footerDiv.innerHTML = footer;
        modalBody.closest('.bg-white').appendChild(footerDiv);
      }
      attachModifierListeners();
    }, 0);
  }

  function attachModifierListeners() {
    const notesInput = document.getElementById('prep-notes-input');
    if (notesInput) {
      notesInput.addEventListener('input', (e) => { prepNotesText = e.target.value; });
    }

    document.querySelectorAll('[data-mod-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modId = btn.getAttribute('data-mod-id');
        const modName = btn.getAttribute('data-mod-name');
        const modPrice = parseFloat(btn.getAttribute('data-mod-price')) || 0;
        const groupType = btn.getAttribute('data-mod-group-type');
        const groupId = btn.getAttribute('data-mod-group-id');

        if (groupType === 'single') {
          const group = store.modifierGroups.find(g => g.id === groupId);
          if (group) group.options.forEach(o => selectedModifiersMap.delete(o.id));
          selectedModifiersMap.set(modId, { id: modId, name: modName, price: modPrice });
        } else {
          if (selectedModifiersMap.has(modId)) {
            selectedModifiersMap.delete(modId);
          } else {
            selectedModifiersMap.set(modId, { id: modId, name: modName, price: modPrice });
          }
        }

        renderModalContent();
      });
    });

    document.getElementById('confirm-add-modifiers-btn')?.addEventListener('click', () => {
      const selectedMods = Array.from(selectedModifiersMap.values());
      const currentNotes = document.getElementById('prep-notes-input')?.value || prepNotesText;
      store.addItemWithModifiers(product.id, selectedMods, currentNotes, 1);
      bus.emit(EVENTS.ITEM_ADDED, { productId: product.id, modifiers: selectedMods });
      closeBoliModal();
    });
  }

  renderModalContent();
}
