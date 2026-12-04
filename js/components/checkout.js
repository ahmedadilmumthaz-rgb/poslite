// BoliFlow POS — Checkout Sidebar (Migrated)
// Uses BoliDesign System components. Integrates split payments.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { openReceiptModal } from '../utils/printer.js';
import { generateOrderId } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliCartItem } from '../../src/modules/pos/cart-item.js';
import { BoliOrderSummary, BoliDiscountPicker } from '../../src/modules/pos/order-summary.js';
import { BoliCustomerSelector, BoliCustomerPhone } from '../../src/modules/pos/customer-selector.js';
import { openSplitPaymentModal } from '../../src/modules/pos/split-payment.js';
import { openSplitBillModal } from '../../src/modules/pos/index.js';
import { holdOrders } from '../../src/modules/pos/hold-orders.js';
import { openTableSelectorModal } from '../../src/modules/pos/table-selector.js';
import { permissions } from '../../src/core/permissions.js';
import { toast } from '../toast.js';
import { thermalHardware } from '../utils/escpos.js';

export function renderCheckoutSidebar(container) {
  const calculations = store.getCartCalculations();
  const customers = store.customers;
  const symbol = store.settings.currencySymbol || '$';
  const cart = store.cart;
  const orderType = cart.orderType || 'TAKEOUT';

  // Smart Combo Optimizer: detect eligible bundles from standalone cart items
  const eligibleCombos = store.detectEligibleCartCombos ? store.detectEligibleCartCombos() : [];
  const comboOptimizerBannerHtml = eligibleCombos.length > 0 ? `
    <div class="mb-3 p-3 rounded-2xl bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 shadow-xs space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-black uppercase text-purple-900 flex items-center gap-1.5">
          <span>💡</span> <span>Combo Bundle Opportunity!</span>
        </span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-600 text-white animate-pulse">Save Money</span>
      </div>
      ${eligibleCombos.map(opt => `
        <div class="p-2.5 rounded-xl bg-white border border-purple-100 flex items-center justify-between gap-2 shadow-2xs">
          <div class="min-w-0">
            <h5 class="text-xs font-black text-slate-800 truncate">${opt.comboName}</h5>
            <p class="text-[10px] text-purple-700 font-semibold mt-0.5">
              Bundle for <strong class="text-purple-900">${formatCurrency(opt.comboTotal, symbol)}</strong> (Save ${formatCurrency(opt.savings, symbol)})
            </p>
          </div>
          <button
            data-apply-combo-id="${opt.comboId}"
            class="h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-extrabold text-[11px] transition shrink-0 cursor-pointer shadow-xs"
            title="Convert cart items into bundled combo"
          >
            Apply Bundle ✨
          </button>
        </div>
      `).join('')}
    </div>
  ` : '';

  // Cart items using BoliDesign component
  const itemsHtml = calculations.items.length > 0 
    ? calculations.items.map(item => BoliCartItem({ item, currencySymbol: symbol })).join('')
    : `
      <div class="h-56 flex flex-col items-center justify-center text-center p-6 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200 my-auto">
        <div class="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xl mb-2">🛒</div>
        <p class="font-bold text-slate-700 text-xs">Your order is empty</p>
        <p class="text-[11px] text-slate-400 mt-1">Select cafe items to customize & add to order</p>
      </div>
    `;

  // Customer selector using BoliDesign component
  const customerSelectorHtml = BoliCustomerSelector({ 
    customers, 
    selectedId: cart.customerId 
  });

  // Phone input for takeaway/delivery
  const phoneHtml = (orderType === 'TAKEOUT' || orderType === 'DELIVERY') 
    ? BoliCustomerPhone({ value: cart.customerPhone || '' }) 
    : '';

  // Delivery details (address, notes, fee)
  const deliveryDetailsHtml = (orderType === 'DELIVERY') ? `
    <div class="p-3 bg-amber-50/60 rounded-2xl border border-amber-200/80 space-y-2 mt-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-black uppercase text-amber-900 flex items-center gap-1.5">
          <span>🛵</span> <span>Delivery Dispatch Details</span>
        </span>
        <span class="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">Required</span>
      </div>
      <div>
        <label class="block text-[10px] font-extrabold text-slate-600 mb-1">Customer Delivery Address <span class="text-red-500">*</span></label>
        <textarea 
          id="cart-delivery-address-input" 
          rows="2" 
          placeholder="Building, street, apartment # / floor, area..." 
          class="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-amber-200 bg-white focus:border-orange-500 focus:outline-none resize-none shadow-xs"
        >${cart.deliveryAddress || ''}</textarea>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[10px] font-extrabold text-slate-600 mb-1">Driver Instructions</label>
          <input 
            id="cart-delivery-notes-input" 
            type="text" 
            placeholder="Gate code, buzzer, call on arrival" 
            value="${cart.deliveryNotes || ''}" 
            class="w-full h-8 px-2.5 text-xs font-semibold rounded-xl border border-amber-200 bg-white focus:border-orange-500 focus:outline-none shadow-xs"
          />
        </div>
        <div>
          <label class="block text-[10px] font-extrabold text-slate-600 mb-1">Delivery Fee (${symbol})</label>
          <input 
            id="cart-delivery-fee-input" 
            type="number" 
            step="0.5" 
            min="0"
            placeholder="3.00" 
            value="${cart.deliveryFee !== undefined && cart.deliveryFee !== null && cart.deliveryFee !== '' ? cart.deliveryFee : (store.settings.deliveryFee || 3.00)}" 
            class="w-full h-8 px-2.5 text-xs font-black text-orange-600 rounded-xl border border-amber-200 bg-white focus:border-orange-500 focus:outline-none shadow-xs"
          />
        </div>
      </div>
    </div>
  ` : '';

  // Loyalty Points & Tier Banner if customer selected
  const selectedCustomer = customers.find(c => c.id === cart.customerId);
  const loyaltyTier = selectedCustomer ? store.getCustomerLoyaltyTier(selectedCustomer) : null;
  const loyaltyPts = Number(selectedCustomer?.loyaltyPts) || 0;
  const redeemRate = Number(store.settings.loyaltyRedeemRate) || 20;
  const maxDiscountVal = Math.round((loyaltyPts / redeemRate) * 100) / 100;
  const loyaltyHtml = (selectedCustomer && (loyaltyPts > 0 || calculations.redeemedPoints > 0 || loyaltyTier)) ? `
    <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200/90 text-xs mt-2 space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${loyaltyTier?.color || 'bg-amber-100 text-amber-800 border-amber-300'}">
          ${loyaltyTier?.badge || 'Bronze'} (${loyaltyTier?.multiplier || 1.0}x Points)
        </span>
        <span class="text-[10px] font-bold text-amber-800">${loyaltyPts} pts available</span>
      </div>
      <div class="flex items-center justify-between">
        <div class="truncate">
          <div class="text-[11px] font-bold text-amber-700">Worth up to ${formatCurrency(maxDiscountVal, symbol)} discount</div>
        </div>
        ${calculations.redeemedPoints > 0 ? `
          <button id="cancel-loyalty-btn" type="button" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-red-600 hover:bg-red-50 font-black text-[11px] transition shrink-0 cursor-pointer shadow-xs" title="Remove loyalty discount">
            ✕ Remove
          </button>
        ` : (loyaltyPts > 0 ? `
          <button id="redeem-loyalty-btn" type="button" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-black text-[11px] shadow-sm transition shrink-0 cursor-pointer" title="Redeem points for discount">
            Redeem
          </button>
        ` : '')}
      </div>
    </div>
  ` : '';

  // Order summary using BoliDesign component
  const orderSummaryHtml = BoliOrderSummary({ 
    calculations, 
    currencySymbol: symbol, 
    taxRate: store.settings.taxRate,
    taxEnabled: store.settings.taxEnabled !== false,
    taxLabel: store.settings.taxLabel || 'Tax',
    serviceChargeEnabled: store.settings.serviceChargeEnabled === true,
    serviceChargeRate: store.settings.serviceChargeRate
  });

  // Discount picker using BoliDesign component
  const discountPickerHtml = BoliDiscountPicker({ 
    discountValue: cart.discountValue, 
    discountType: cart.discountType 
  });

  // Split bill button
  const splitBillBtnHtml = `
    <button 
      id="split-bill-action-btn"
      class="h-12 px-3.5 rounded-2xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition flex items-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      title="Split bill evenly or by item"
      ${calculations.items.length === 0 ? 'disabled' : ''}
    >
      <span>✂️</span>
      <span class="hidden sm:inline">Split</span>
    </button>
  `;

  // Promo code / Happy hour banner
  const promoAndHappyHourHtml = `
    ${calculations.happyHourActive ? `
      <div class="mt-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center justify-between">
        <span class="flex items-center gap-1.5"><span>🍻</span> <span>Happy Hour (${store.settings.happyHourDiscount || 15}% OFF)</span></span>
        <span class="font-extrabold text-amber-900">-${formatCurrency(calculations.happyHourDiscount || 0, symbol)}</span>
      </div>
    ` : ''}
    <div class="mt-2 flex items-center gap-1.5">
      ${cart.promoCode ? `
        <div class="flex-1 h-9 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span class="truncate">🏷️ ${cart.promoCode} (-${formatCurrency(calculations.promoDiscount || 0, symbol)})</span>
          <button id="remove-promo-code-btn" type="button" class="text-emerald-500 hover:text-emerald-700 text-xs font-black cursor-pointer ml-2">✕</button>
        </div>
      ` : `
        <input id="promo-code-input" type="text" placeholder="Promo code" class="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold uppercase text-slate-800 placeholder:normal-case placeholder:font-normal focus:border-orange-500 focus:outline-none" />
        <button id="apply-promo-code-btn" type="button" class="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer">Apply</button>
      `}
    </div>
  `;

  // Hold Orders button (permission-gated)
  const holdButtonHtml = permissions.can('hold_orders') ? `
    <button 
      id="hold-current-order-btn"
      class="h-12 px-3.5 rounded-2xl border border-amber-300 hover:bg-amber-50 text-amber-700 font-bold text-xs transition flex items-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      title="Hold this order"
      ${calculations.items.length === 0 ? 'disabled' : ''}
    >
      <span>📋</span>
      <span class="hidden sm:inline">Hold</span>
    </button>
  ` : '';

  container.innerHTML = `
    <aside class="w-full lg:w-[420px] bg-white border-l border-slate-100 flex flex-col h-full shrink-0 shadow-xl lg:shadow-none">
      <!-- SIDEBAR HEADER -->
      <div class="p-4 border-b border-slate-100 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <button id="close-mobile-cart-btn" class="lg:hidden w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center text-sm transition shrink-0" title="Close Cart">✕</button>
          <div>
            <h2 class="text-lg font-extrabold text-slate-900 tracking-tight">Current Order</h2>
            <div class="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span class="text-xs font-bold text-orange-600">Mode: ${orderType === 'DINE_IN' ? '🍽️ Dine-In' : orderType === 'DELIVERY' ? '🛵 Delivery' : '🛍️ Takeout'}</span>
              ${orderType === 'DINE_IN' ? `
                <button id="cart-change-table-btn" type="button" class="text-[11px] font-black px-2 py-0.5 rounded-lg bg-orange-100/90 text-orange-800 hover:bg-orange-200 transition cursor-pointer border border-orange-200" title="Assign or Change Table">
                  ${cart.tableName ? `Table: ${cart.tableName}` : '+ Pick Table'}
                </button>
              ` : ''}
              <button id="cart-rush-toggle-btn" type="button" class="text-[10px] font-black px-2 py-0.5 rounded-lg transition cursor-pointer border flex items-center gap-1 ${cart.isRush ? 'bg-red-500 text-white border-red-600 shadow-xs animate-pulse' : 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-600 border-slate-200'}" title="Toggle VIP / Priority Rush Ticket">
                <span>🔥</span>
                <span>${cart.isRush ? 'VIP RUSH' : 'Rush'}</span>
              </button>
            </div>
          </div>
        </div>
        ${BoliButton({ 
          id: 'clear-cart-btn', 
          variant: 'iconDanger', 
          icon: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>'
        })}
      </div>

      <!-- CUSTOMER & CONTACT -->
      <div class="px-4 py-2.5 bg-slate-50/50 border-b border-slate-100 space-y-2 shrink-0">
        ${customerSelectorHtml}
        ${loyaltyHtml}
        ${phoneHtml}
        ${deliveryDetailsHtml}
      </div>

      <!-- CART ITEMS -->
      <div class="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        ${comboOptimizerBannerHtml}
        ${itemsHtml}
      </div>

      <!-- TOTALS & ACTIONS -->
      <div class="border-t border-slate-100 p-4 bg-slate-50/30 shrink-0">
        ${discountPickerHtml}
        ${promoAndHappyHourHtml}
        ${orderSummaryHtml}

        <!-- PAYMENT & ACTIONS -->
        <div class="mt-3 flex items-center gap-2">
          ${holdButtonHtml}
          ${splitBillBtnHtml}

          <button 
            id="continue-payment-btn"
            ${calculations.items.length === 0 ? 'disabled' : ''}
            class="flex-1 h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 transition flex items-center justify-between px-4 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="View payment methods and checkout"
          >
            <span class="flex items-center gap-2">
              <span class="text-base">💳</span>
              <span>Payment</span>
            </span>
            <span class="flex items-center gap-1.5 font-black text-base">
              <span>${formatCurrency(calculations.grandTotal, symbol)}</span>
              <span class="text-xs">→</span>
            </span>
          </button>
        </div>
      </div>
    </aside>
  `;

  // === Event Listeners ===

  document.getElementById('close-mobile-cart-btn')?.addEventListener('click', () => {
    const cartContainer = document.getElementById('cart-sidebar-container');
    if (cartContainer) cartContainer.style.display = 'none';
  });

  document.getElementById('clear-cart-btn')?.addEventListener('click', () => {
    if (store.cart.items.length === 0) return;
    if (confirm('Are you sure you want to clear the current order?')) {
      store.clearCart();
      bus.emit(EVENTS.CART_CLEARED);
    }
  });

  document.getElementById('cart-customer-select')?.addEventListener('change', (e) => {
    store.setCartCustomer(e.target.value);
  });

  document.getElementById('cart-phone-input')?.addEventListener('input', (e) => {
    store.setCartCustomerPhone(e.target.value);
  });

  document.getElementById('cart-delivery-address-input')?.addEventListener('input', (e) => {
    store.cart.deliveryAddress = e.target.value;
    store.saveCart();
  });

  document.getElementById('cart-delivery-notes-input')?.addEventListener('input', (e) => {
    store.cart.deliveryNotes = e.target.value;
    store.saveCart();
  });

  document.getElementById('cart-delivery-fee-input')?.addEventListener('input', (e) => {
    const feeVal = parseFloat(e.target.value);
    store.cart.deliveryFee = isNaN(feeVal) ? 0 : Math.max(0, feeVal);
    store.saveCart();
    renderCheckoutSidebar(container);
  });

  document.getElementById('redeem-loyalty-btn')?.addEventListener('click', () => {
    const cust = store.customers.find(c => c.id === store.cart.customerId);
    if (!cust) return;
    const rate = Number(store.settings.loyaltyRedeemRate) || 20;
    const neededForSubtotal = Math.ceil((calculations.subtotal || 0) * rate);
    const ptsToRedeem = Math.min(Number(cust.loyaltyPts) || 0, neededForSubtotal);
    store.setCartLoyaltyRedemption(ptsToRedeem);
    toast.success(`Redeemed ${ptsToRedeem} points for discount!`);
    renderCheckoutSidebar(container);
  });

  document.getElementById('cancel-loyalty-btn')?.addEventListener('click', () => {
    store.setCartLoyaltyRedemption(0);
    renderCheckoutSidebar(container);
  });

  document.getElementById('cart-rush-toggle-btn')?.addEventListener('click', () => {
    const nextRush = !store.cart.isRush;
    store.setCartRush(nextRush, nextRush ? 'VIP / Priority' : '');
    toast.info(nextRush ? '🔥 Rush Order enabled (Priority Kitchen Ticket)' : 'Standard ticket priority restored');
    renderCheckoutSidebar(container);
  });

  // Smart Combo Optimizer: 1-click bundle convert button
  container.querySelectorAll('[data-apply-combo-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const comboId = btn.getAttribute('data-apply-combo-id');
      const opt = eligibleCombos.find(c => c.comboId === comboId);
      if (opt) {
        store.convertCartItemsToCombo(opt.comboId, opt.matches);
        toast.success(`✨ Applied ${opt.comboName}! Saved ${formatCurrency(opt.savings, symbol)}`);
        renderCheckoutSidebar(container);
      }
    });
  });

  // Quantity change buttons
  container.querySelectorAll('[data-qty-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lineId = btn.getAttribute('data-line-id');
      const change = parseInt(btn.getAttribute('data-qty-btn'));
      const item = store.cart.items.find(i => (i.lineId ? i.lineId === lineId : i.productId === lineId));
      if (item) {
        store.updateCartQty(lineId, item.qty + change);
        bus.emit(EVENTS.CART_UPDATED, { lineId, qty: item.qty + change });
      }
    });
  });

  // Remove item
  container.querySelectorAll('[data-remove-line-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lineId = btn.getAttribute('data-remove-line-id');
      store.removeFromCart(lineId);
      bus.emit(EVENTS.ITEM_REMOVED, { lineId });
    });
  });

  // Cycle item dining course (DRINKS -> STARTER -> MAINS -> DESSERT)
  container.querySelectorAll('[data-cycle-course-line-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const lineId = btn.getAttribute('data-cycle-course-line-id');
      const item = store.cart.items.find(i => (i.lineId ? i.lineId === lineId : i.productId === lineId));
      if (item) {
        const sequence = ['DRINKS', 'STARTER', 'MAINS', 'DESSERT'];
        const currentCourse = item.course || 'MAINS';
        const nextIdx = (sequence.indexOf(currentCourse) + 1) % sequence.length;
        const nextCourse = sequence[nextIdx];
        store.setCartItemCourse(lineId, nextCourse);
      }
    });
  });

  // Discount selection
  container.querySelectorAll('[data-discount-val]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = parseFloat(btn.getAttribute('data-discount-val'));
      if (val === 10) {
        store.setCartDiscount('percent', 10);
      } else {
        store.setCartDiscount('fixed', val);
      }
    });
  });

  // Change or pick table
  document.getElementById('cart-change-table-btn')?.addEventListener('click', () => {
    openTableSelectorModal();
  });

  // Hold current order
  document.getElementById('hold-current-order-btn')?.addEventListener('click', () => {
    if (store.cart.items.length === 0) return;
    const defaultLabel = store.cart.tableName || '';
    const label = prompt('Enter a label for this held order (e.g. "Table 3"):', defaultLabel);
    if (label !== null) {
      holdOrders.holdOrder(store.cart, label);
      store.clearCart();
      bus.emit(EVENTS.CART_CLEARED, { held: true });
    }
  });

  // Split bill
  document.getElementById('split-bill-action-btn')?.addEventListener('click', () => {
    if (store.cart.items.length === 0) return;
    openSplitBillModal();
  });

  // Apply promo code
  const handleApplyPromo = () => {
    const val = document.getElementById('promo-code-input')?.value;
    if (!val) return;
    const res = store.applyPromoCode(val);
    if (res.success) {
      toast.success(res.message);
      renderCheckoutSidebar(container);
    } else {
      toast.warn(res.message);
    }
  };

  document.getElementById('apply-promo-code-btn')?.addEventListener('click', handleApplyPromo);
  document.getElementById('promo-code-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApplyPromo();
    }
  });

  document.getElementById('remove-promo-code-btn')?.addEventListener('click', () => {
    store.removePromoCode();
    toast.info('Promo code removed.');
    renderCheckoutSidebar(container);
  });

  // Continue to payment
  document.getElementById('continue-payment-btn')?.addEventListener('click', () => {
    if (store.cart.orderType === 'DELIVERY' && !store.cart.deliveryAddress?.trim()) {
      toast.error('Please enter a delivery address for delivery orders');
      document.getElementById('cart-delivery-address-input')?.focus();
      return;
    }
    openPaymentModal();
  });
}

function openPaymentModal() {
  const calculations = store.getCartCalculations();
  const symbol = store.settings.currencySymbol || '$';
  const customer = store.customers.find(c => c.id === store.cart.customerId) || null;
  const orderType = store.cart.orderType || 'TAKEOUT';
  const enabledMethods = store.getPaymentMethods();

  let selectedTipPercent = 0; // 0, 10, 15, 20, 'custom'
  let tipAmount = 0;
  let total = calculations.grandTotal;
  let tendered = total;
  const secInfo = store.getSecondaryCurrencyInfo ? store.getSecondaryCurrencyInfo() : { enabled: false };
  let tenderCurrency = 'PRIMARY'; // 'PRIMARY' | 'SECONDARY'
  let foreignTender = (secInfo.enabled && store.convertToSecondary) ? store.convertToSecondary(total) : 0;
  let bankReference = '';
  let bankNotes = '';
  let bankDate = new Date().toISOString().slice(0, 10);
  let giftCardNumber = '';
  let verifiedGiftCard = null;
  let giftCardError = '';

  function getMethodError() {
    const method = store.cart.paymentMethod;
    if (method === 'account') {
      if (!customer) return 'Select a customer to charge to their account.';
      if (!store.canChargeCustomer(customer, total)) {
        const available = store.getCustomerCreditAvailable(customer);
        return `Customer credit limit exceeded — only ${formatCurrency(Math.max(0, available), symbol)} available.`;
      }
    }
    if (method === 'giftCard') {
      if (!giftCardNumber) return 'Enter or scan a gift card number.';
      if (!verifiedGiftCard) return 'Click "Check Balance" to verify gift card.';
      if (Number(verifiedGiftCard.currentBalance) < total) {
        return `Gift card balance (${formatCurrency(verifiedGiftCard.currentBalance, symbol)}) is less than total.`;
      }
    }
    if (method === 'cash') {
      if (tenderCurrency === 'SECONDARY' && secInfo.enabled) {
        const conv = Math.round((foreignTender * secInfo.rate) * 100) / 100;
        if (conv < total) return `Foreign cash tendered (${secInfo.symbol}${foreignTender} ${secInfo.code} = ${formatCurrency(conv, symbol)}) is less than total.`;
      } else {
        if (tendered < total) return 'Cash tendered is less than the total.';
      }
    }
    return null;
  }

  function launchSplitPayment() {
    closeBoliModal();
    openSplitPaymentModal({
      total,
      symbol,
      onConfirm: (payments) => {
        const paidDate = new Date().toISOString();
        const order = {
          id: generateOrderId(),
          timestamp: paidDate,
          orderType: store.cart.orderType || 'TAKEOUT',
          tableId: store.cart.tableId || null,
          tableName: store.cart.tableName || null,
          customerName: customer?.name || 'Walk-in Customer',
          customerId: customer?.id || '',
          customerPhone: store.cart.customerPhone || '',
          items: calculations.items.map(i => ({
            productId: i.productId,
            name: i.product?.name || 'Item',
            variantId: i.variantId || null,
            variantName: i.variantName || null,
            qty: i.qty,
            price: i.price,
            total: i.itemTotal,
            modifiers: i.selectedModifiers || [],
            prepNotes: i.prepNotes || ''
          })),
          subtotal: calculations.subtotal,
          discount: calculations.discountAmount,
          tax: calculations.taxAmount,
          serviceCharge: calculations.serviceChargeAmount,
          tip: tipAmount,
          total: total,
          paymentMethod: 'SPLIT',
          payments: payments,
          amountTendered: total,
          change: 0,
          counterName: store.settings.counterName || 'Express Register 01',
          outletId: store.settings.activeOutletId || 'outlet-1',
          status: 'NEW'
        };

        store.completeSale(order);
        if (order.paymentMethod === 'cash' || (order.payments || []).some(p => p.method === 'cash')) {
          thermalHardware.kickDrawer();
        }
        bus.emit(EVENTS.ORDER_CREATED, { order });
        closeBoliModal();
        openReceiptModal(order);
      }
    });
  }

  function renderPaymentContent() {
    const isForeign = store.cart.paymentMethod === 'cash' && tenderCurrency === 'SECONDARY' && secInfo.enabled;
    const effectiveTenderedPrimary = isForeign
      ? Math.round((foreignTender * secInfo.rate) * 100) / 100
      : tendered;
    const change = Math.max(0, Math.round((effectiveTenderedPrimary - total) * 100) / 100);
    const changeSecondary = (secInfo.enabled && store.convertToSecondary) ? store.convertToSecondary(change) : 0;
    const methodError = getMethodError();

    const methods = [
      { id: 'cash', label: '💵 Cash' },
      { id: 'card', label: '💳 Card' },
      { id: 'qr', label: '📱 QR Code' },
      { id: 'bankTransfer', label: '🏦 Bank Transfer' },
      { id: 'account', label: '🧾 Customer Account' },
    ].filter(m => enabledMethods[m.id] !== false);

    if (permissions.can('split_payments')) {
      methods.push({ id: 'split', label: '💳 Split Payment' });
    }

    const methodButtonsHtml = methods.map(m => `
      <button data-modal-pay-type="${m.id}" class="h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 transition ${store.cart.paymentMethod === m.id ? 'border-orange-500 bg-orange-50 text-orange-600 shadow-sm' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}">
        ${m.label}
      </button>
    `).join('');

    const tipSelectorHtml = `
      <div class="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 space-y-2">
        <div class="flex items-center justify-between text-xs font-bold text-slate-700">
          <span class="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
            <span>☕</span>
            <span>Customer Tip / Gratuity</span>
          </span>
          <span class="text-xs font-black ${tipAmount > 0 ? 'text-emerald-600' : 'text-slate-400'}">
            ${tipAmount > 0 ? `+${formatCurrency(tipAmount, symbol)}` : 'No Tip'}
          </span>
        </div>
        <div class="grid grid-cols-5 gap-1.5">
          <button type="button" data-tip-preset="0" class="py-2 rounded-xl border text-xs font-black transition cursor-pointer ${selectedTipPercent === 0 ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">
            None
          </button>
          <button type="button" data-tip-preset="10" class="py-2 rounded-xl border text-xs font-black transition cursor-pointer ${selectedTipPercent === 10 ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">
            10%
          </button>
          <button type="button" data-tip-preset="15" class="py-2 rounded-xl border text-xs font-black transition cursor-pointer ${selectedTipPercent === 15 ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">
            15%
          </button>
          <button type="button" data-tip-preset="20" class="py-2 rounded-xl border text-xs font-black transition cursor-pointer ${selectedTipPercent === 20 ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">
            20%
          </button>
          <button type="button" data-tip-preset="custom" class="py-2 rounded-xl border text-xs font-black transition cursor-pointer ${selectedTipPercent === 'custom' ? 'bg-orange-500 text-white border-orange-500 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}">
            Custom
          </button>
        </div>
        ${selectedTipPercent === 'custom' ? `
          <div class="flex items-center gap-2 pt-1">
            <span class="text-xs font-extrabold text-slate-500">${symbol}</span>
            <input 
              id="modal-custom-tip-input" 
              type="number" 
              step="0.50" 
              min="0"
              value="${tipAmount || ''}" 
              placeholder="Enter custom tip amount" 
              class="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs font-extrabold text-slate-800 focus:border-orange-500 focus:outline-none"
            />
          </div>
        ` : ''}
      </div>
    `;

    const cashInputHtml = store.cart.paymentMethod === 'cash' ? `
      <div>
        <div class="flex items-center justify-between mb-2">
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider">Cash Tendered</label>
          ${secInfo.enabled ? `
            <div class="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                id="tender-curr-primary-btn"
                class="px-2.5 py-1 rounded-lg font-black transition cursor-pointer ${tenderCurrency === 'PRIMARY' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-900'}"
              >
                ${symbol} ${store.settings.primaryCurrencyCode || 'Base'}
              </button>
              <button
                type="button"
                id="tender-curr-sec-btn"
                class="px-2.5 py-1 rounded-lg font-black transition cursor-pointer ${tenderCurrency === 'SECONDARY' ? 'bg-orange-500 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'}"
              >
                ${secInfo.symbol} ${secInfo.code}
              </button>
            </div>
          ` : ''}
        </div>

        ${isForeign ? `
          <div class="space-y-2 mb-3">
            <div class="flex items-center gap-2">
              <span class="text-lg font-bold text-slate-400 pl-3">${secInfo.symbol}</span>
              <input 
                id="foreign-tendered-input"
                type="number"
                step="0.01"
                value="${foreignTender || ''}"
                placeholder="Enter ${secInfo.code} cash amount"
                class="flex-1 h-12 rounded-xl border-2 border-orange-500 px-3 text-lg font-extrabold text-slate-900 focus:border-orange-600 focus:outline-none"
              />
            </div>
            <div class="p-2.5 bg-orange-50/70 border border-orange-200 rounded-xl flex items-center justify-between text-xs text-orange-950 font-bold">
              <span>💱 1 ${secInfo.code} = ${secInfo.rate} ${symbol}</span>
              <span>Converts to: <strong class="text-orange-600 text-sm">${formatCurrency(effectiveTenderedPrimary, symbol)}</strong></span>
            </div>
          </div>
        ` : `
          <div class="flex items-center gap-2 mb-3">
            <span class="text-lg font-bold text-slate-400 pl-3">${symbol}</span>
            <input 
              id="cash-tendered-input"
              type="number"
              step="0.01"
              value="${tendered}"
              class="flex-1 h-12 rounded-xl border-2 border-slate-200 px-3 text-lg font-extrabold text-slate-900 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <div class="grid grid-cols-4 gap-2">
            <button type="button" data-tender-preset="${total}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 cursor-pointer">Exact</button>
            <button type="button" data-tender-preset="${Math.ceil(total)}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 cursor-pointer">${symbol}${Math.ceil(total)}</button>
            <button type="button" data-tender-preset="${Math.ceil(total / 10) * 10 || 10}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 cursor-pointer">${symbol}${Math.ceil(total / 10) * 10 || 10}</button>
            <button type="button" data-tender-preset="${Math.max(50, Math.ceil(total / 50) * 50)}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700 cursor-pointer">${symbol}${Math.max(50, Math.ceil(total / 50) * 50)}</button>
          </div>
        `}

        <div class="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-between">
          <span class="text-xs font-bold text-emerald-800 uppercase tracking-wider">Change to return:</span>
          <div class="text-right">
            <span id="payment-change-amount" class="text-2xl font-extrabold text-emerald-600">${formatCurrency(change, symbol)}</span>
            ${secInfo.enabled ? `
              <div id="payment-change-sec-amount" class="text-xs text-emerald-700 font-bold mt-0.5 ${change > 0 ? '' : 'hidden'}">≈ ${secInfo.symbol}${changeSecondary} ${secInfo.code}</div>
            ` : ''}
          </div>
        </div>
      </div>
    ` : '';

    const cardHtml = store.cart.paymentMethod === 'card' ? `
      <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center">
        <div class="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto text-xl mb-2">💳</div>
        <div class="font-bold text-slate-800 text-sm">Card Reader Active</div>
        <div class="text-xs text-slate-400 mt-1">Tap phone or chip card on terminal reader</div>
      </div>
    ` : '';

    const qrHtml = store.cart.paymentMethod === 'qr' ? `
      <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center">
        <div class="w-24 h-24 bg-white border border-slate-300 rounded-xl mx-auto flex items-center justify-center font-mono text-[10px] text-slate-400 mb-2 shadow-inner">
          [ SCAN QR ]
        </div>
        <div class="font-bold text-slate-800 text-xs">Scan QR with payment app</div>
      </div>
    ` : '';

    const bankHtml = store.cart.paymentMethod === 'bankTransfer' ? `
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div class="text-xs font-bold text-slate-700 uppercase tracking-wider">Bank Transfer Details</div>
        <input 
          id="bank-reference-input"
          type="text"
          value="${bankReference}"
          placeholder="Reference number (optional)"
          class="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
        />
        <input 
          id="bank-notes-input"
          type="text"
          value="${bankNotes}"
          placeholder="Notes (optional)"
          class="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
        />
        <div>
          <label class="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Transfer Date</label>
          <input 
            id="bank-date-input"
            type="date"
            value="${bankDate}"
            class="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
          />
        </div>
        <p class="text-[11px] text-slate-400">Mark the order paid after funds arrive in your account.</p>
      </div>
    ` : '';

    const accountHtml = store.cart.paymentMethod === 'account' ? `
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
        ${customer ? `
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-slate-700 uppercase tracking-wider">Charging Account</span>
            <span class="text-sm font-extrabold text-slate-900">${customer.name}</span>
          </div>
          <div class="space-y-1.5 text-xs text-slate-600">
            <div class="flex justify-between"><span>Current Balance</span><span class="font-bold ${store.getCustomerBalance(customer.id) > 0 ? 'text-red-600' : 'text-emerald-600'}">${formatCurrency(store.getCustomerBalance(customer.id), symbol)}</span></div>
            <div class="flex justify-between"><span>Credit Limit</span><span class="font-bold text-slate-900">${formatCurrency(store.getCustomerLimit(customer), symbol)}</span></div>
            <div class="flex justify-between"><span>Available Credit</span><span class="font-bold text-slate-800">${formatCurrency(Math.max(0, store.getCustomerCreditAvailable(customer)), symbol)}</span></div>
            <div class="flex justify-between pt-1 border-t border-slate-200"><span>This order charges</span><span class="font-extrabold text-orange-600">${formatCurrency(total, symbol)}</span></div>
          </div>
          ${methodError ? `<p class="mt-3 text-[11px] font-bold text-red-500 bg-red-50 border border-red-100 rounded-xl px-3 py-2">⚠️ ${methodError}</p>` : `<p class="mt-3 text-[11px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">✓ Within credit limit — will be added to ${customer.name}'s balance.</p>`}
        ` : `
          <p class="text-sm font-bold text-red-500">⚠️ No customer selected.</p>
          <p class="text-xs text-slate-500 mt-1">Go back and pick a customer in the Current Order panel before charging to account.</p>
        `}
      </div>
    ` : '';

    const splitHtml = store.cart.paymentMethod === 'split' ? `
      <div class="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 text-center space-y-3">
        <div class="w-12 h-12 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mx-auto text-xl">💳</div>
        <div>
          <div class="font-extrabold text-slate-900 text-sm">Split Order Payment</div>
          <div class="text-xs text-slate-500 mt-1">Divide the ${formatCurrency(total, symbol)} total across multiple payment tenders (Cash, Card, QR).</div>
        </div>
        <button id="modal-launch-split-btn" type="button" class="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs shadow-md shadow-orange-500/20 transition cursor-pointer">
          Configure Split Amounts →
        </button>
      </div>
    ` : '';

    const giftCardHtml = store.cart.paymentMethod === 'giftCard' ? `
      <div class="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-3">
        <div class="flex items-center gap-2">
          <span class="text-2xl">🎁</span>
          <div>
            <div class="font-extrabold text-slate-900 text-xs">Redeem Stored-Value Gift Card</div>
            <div class="text-[11px] text-slate-500">Scan card barcode or enter the gift card code</div>
          </div>
        </div>

        <div class="flex gap-2">
          <input 
            id="modal-gift-card-input"
            type="text"
            value="${giftCardNumber}"
            placeholder="e.g. GC-8492-4912"
            class="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 font-mono font-bold text-xs uppercase focus:border-orange-500 focus:outline-none bg-white"
          />
          <button
            id="modal-check-gift-card-btn"
            type="button"
            class="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs transition cursor-pointer shrink-0"
          >
            Check Balance
          </button>
        </div>

        ${verifiedGiftCard ? `
          <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
            <div class="flex items-center justify-between font-extrabold text-emerald-900">
              <span class="flex items-center gap-1.5">
                <span>✓ Verified:</span>
                <span class="font-mono text-[11px] text-emerald-700">${verifiedGiftCard.cardNumber}</span>
              </span>
              <span class="text-sm font-black text-emerald-700">${formatCurrency(verifiedGiftCard.currentBalance, symbol)}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-emerald-800">
              <span>Redeemed on this order:</span>
              <span class="font-bold">-${formatCurrency(Math.min(total, verifiedGiftCard.currentBalance), symbol)}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-emerald-200/60">
              <span>Remaining balance after order:</span>
              <span class="font-bold text-slate-700">${formatCurrency(Math.max(0, verifiedGiftCard.currentBalance - total), symbol)}</span>
            </div>
          </div>
        ` : ''}

        ${giftCardError ? `
          <p class="text-[11px] font-bold text-red-500 bg-red-50 border border-red-100 rounded-xl px-3 py-2">⚠️ ${giftCardError}</p>
        ` : ''}
      </div>
    ` : '';

    const content = `
      <div class="my-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-5 text-center shadow-lg relative overflow-hidden">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-widest">Total Amount Due</div>
        <div id="modal-total-display" class="text-4xl font-black text-orange-400 mt-1">${formatCurrency(total, symbol)}</div>
        ${secInfo.enabled && store.convertToSecondary ? `
          <div class="inline-block mt-1.5 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-bold text-slate-300">
            ≈ ${secInfo.symbol}${store.convertToSecondary(total)} ${secInfo.code} <span class="text-[10px] text-slate-400">(@ ${secInfo.rate})</span>
          </div>
        ` : ''}
        <div class="text-[11px] text-slate-400 mt-1.5 flex items-center justify-center gap-1.5">
          <span>${calculations.items.length} item line(s) • ${orderType === 'DINE_IN' ? '🍽️ Dine-In' : orderType === 'DELIVERY' ? '🛵 Delivery' : '🛍️ Takeout'}</span>
          ${tipAmount > 0 ? `<span class="text-emerald-400 font-bold">(+${formatCurrency(tipAmount, symbol)} tip)</span>` : ''}
        </div>
      </div>
      <div class="space-y-3.5">
        ${tipSelectorHtml}

        <div class="bg-red-50/70 border border-red-200 rounded-2xl p-3 flex items-center justify-between">
          <label for="modal-rush-order-check" class="flex items-center gap-2.5 cursor-pointer select-none">
            <input 
              type="checkbox" 
              id="modal-rush-order-check" 
              class="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-red-300 cursor-pointer"
              ${store.cart.isRush ? 'checked' : ''}
            />
            <div>
              <div class="text-xs font-black text-red-800 flex items-center gap-1">
                <span>🔥</span>
                <span>VIP / Rush Order (Priority Kitchen Ticket)</span>
              </div>
              <div class="text-[10px] text-red-600 font-semibold">Bumps ticket to top of KDS display & triggers escalating alert chime</div>
            </div>
          </label>
        </div>

        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Select Payment Method</label>
          <div class="grid grid-cols-2 lg:grid-cols-3 gap-2">
            ${methodButtonsHtml}
          </div>
        </div>
        ${cashInputHtml}
        ${cardHtml}
        ${qrHtml}
        ${bankHtml}
        ${accountHtml}
        ${splitHtml}
        ${giftCardHtml}
      </div>
    `;

    const confirmBtnLabel = store.cart.paymentMethod === 'split'
      ? 'Configure Split Amounts →'
      : store.cart.paymentMethod === 'account'
        ? 'Charge to Account'
        : store.cart.paymentMethod === 'giftCard'
          ? 'Pay with Gift Card'
          : 'Submit Ticket to Kitchen';

    const confirmBtnIcon = store.cart.paymentMethod === 'split'
      ? '💳'
      : store.cart.paymentMethod === 'account'
        ? '🧾'
        : store.cart.paymentMethod === 'giftCard'
          ? '🎁'
          : '👨‍🍳';

    const footer = `
      <div class="flex gap-3">
        ${BoliButton({ id: 'cancel-payment-btn', label: 'Cancel', variant: 'secondary' })}
        ${BoliButton({ 
          id: 'confirm-sale-btn', 
          label: confirmBtnLabel, 
          variant: 'primary', 
          icon: confirmBtnIcon,
          disabled: !!methodError,
          className: 'flex-1'
        })}
      </div>
    `;

    openBoliModalWithFooter({
      id: 'payment-modal',
      title: 'Payment Methods & Checkout',
      content,
      footer,
      size: 'md'
    });

    store.broadcastCFD('CFD_PAYMENT_ACTIVE', {
      method: store.cart.paymentMethod,
      total,
      tip: tipAmount,
      showQr: store.cart.paymentMethod === 'qr',
      qrData: `BOLIPOS_PAY:${total.toFixed(2)}`
    });

    attachPaymentListeners();
  }

  function attachPaymentListeners() {
    document.getElementById('cancel-payment-btn')?.addEventListener('click', () => {
      closeBoliModal();
      store.broadcastCFDCart();
    });

    document.getElementById('modal-rush-order-check')?.addEventListener('change', (e) => {
      store.setCartRush(e.target.checked, e.target.checked ? 'VIP / Priority' : '');
    });

    document.getElementById('modal-launch-split-btn')?.addEventListener('click', launchSplitPayment);

    // Tip selection buttons
    document.querySelectorAll('[data-tip-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-tip-preset');
        if (preset === 'custom') {
          selectedTipPercent = 'custom';
        } else {
          selectedTipPercent = parseInt(preset, 10);
          tipAmount = selectedTipPercent > 0 ? Math.round(calculations.subtotal * (selectedTipPercent / 100) * 100) / 100 : 0;
        }
        total = Math.round((calculations.grandTotal + tipAmount) * 100) / 100;
        tendered = total;
        renderPaymentContent();
      });
    });

    const customTipInput = document.getElementById('modal-custom-tip-input');
    customTipInput?.addEventListener('input', (e) => {
      tipAmount = Math.max(0, parseFloat(e.target.value) || 0);
      total = Math.round((calculations.grandTotal + tipAmount) * 100) / 100;
      tendered = total;
      const totalDisplay = document.getElementById('modal-total-display');
      if (totalDisplay) totalDisplay.textContent = formatCurrency(total, symbol);
      const cashInput = document.getElementById('cash-tendered-input');
      if (cashInput && store.cart.paymentMethod === 'cash') {
        cashInput.value = tendered;
        const changeEl = document.getElementById('payment-change-amount');
        if (changeEl) changeEl.textContent = formatCurrency(0, symbol);
      }
    });

    document.querySelectorAll('[data-modal-pay-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const payType = btn.getAttribute('data-modal-pay-type');
        store.setPaymentMethod(payType);
        renderPaymentContent();
      });
    });

    const cashInput = document.getElementById('cash-tendered-input');
    if (cashInput) {
      const updateCashState = () => {
        const error = cashInput && tendered < total;
        const changeEl = document.getElementById('payment-change-amount');
        const confirmBtn = document.getElementById('confirm-sale-btn');
        if (changeEl) changeEl.textContent = formatCurrency(Math.max(0, Math.round((tendered - total) * 100) / 100), symbol);
        if (confirmBtn) {
          confirmBtn.disabled = !!error;
          confirmBtn.classList.toggle('opacity-50', !!error);
        }
      };
      cashInput.addEventListener('input', (e) => {
        tendered = parseFloat(e.target.value) || 0;
        updateCashState();
      });
      cashInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.getElementById('confirm-sale-btn')?.click();
        }
      });
      updateCashState();
    }

    // Foreign currency tender toggles and input
    document.getElementById('tender-curr-primary-btn')?.addEventListener('click', () => {
      tenderCurrency = 'PRIMARY';
      renderPaymentContent();
    });

    document.getElementById('tender-curr-sec-btn')?.addEventListener('click', () => {
      tenderCurrency = 'SECONDARY';
      if (!foreignTender) {
        foreignTender = (secInfo.enabled && store.convertToSecondary) ? parseFloat(store.convertToSecondary(total)) || 0 : 0;
      }
      renderPaymentContent();
    });

    const foreignInput = document.getElementById('foreign-tendered-input');
    if (foreignInput) {
      const updateForeignState = () => {
        const effectivePrimary = Math.round((foreignTender * secInfo.rate) * 100) / 100;
        const changePrimary = Math.max(0, Math.round((effectivePrimary - total) * 100) / 100);
        const changeSec = (secInfo.enabled && store.convertToSecondary) ? store.convertToSecondary(changePrimary) : 0;
        const err = effectivePrimary < total;

        const convertsEl = document.getElementById('foreign-converts-display');
        if (convertsEl) convertsEl.textContent = formatCurrency(effectivePrimary, symbol);
        const changeEl = document.getElementById('payment-change-amount');
        if (changeEl) changeEl.textContent = formatCurrency(changePrimary, symbol);
        const changeSecEl = document.getElementById('payment-change-sec-amount');
        if (changeSecEl) {
          changeSecEl.textContent = `≈ ${secInfo.symbol}${changeSec} ${secInfo.code}`;
          changeSecEl.classList.toggle('hidden', changePrimary <= 0);
        }
        const confirmBtn = document.getElementById('confirm-sale-btn');
        if (confirmBtn) {
          confirmBtn.disabled = !!err;
          confirmBtn.classList.toggle('opacity-50', !!err);
        }
      };

      foreignInput.addEventListener('input', (e) => {
        foreignTender = parseFloat(e.target.value) || 0;
        updateForeignState();
      });
      foreignInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.getElementById('confirm-sale-btn')?.click();
        }
      });
      updateForeignState();
    }

    const bankRefInput = document.getElementById('bank-reference-input');
    bankRefInput?.addEventListener('input', (e) => { bankReference = e.target.value; });
    const bankNotesInput = document.getElementById('bank-notes-input');
    bankNotesInput?.addEventListener('input', (e) => { bankNotes = e.target.value; });
    const bankDateInput = document.getElementById('bank-date-input');
    bankDateInput?.addEventListener('change', (e) => { bankDate = e.target.value; });

    const giftCardInput = document.getElementById('modal-gift-card-input');
    giftCardInput?.addEventListener('input', (e) => {
      giftCardNumber = e.target.value.trim().toUpperCase();
      verifiedGiftCard = null;
      giftCardError = '';
    });
    giftCardInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('modal-check-gift-card-btn')?.click();
      }
    });

    document.getElementById('modal-check-gift-card-btn')?.addEventListener('click', () => {
      if (!giftCardNumber) {
        giftCardError = 'Please enter or scan a gift card number';
        verifiedGiftCard = null;
        renderPaymentContent();
        return;
      }
      const card = store.lookupGiftCard(giftCardNumber);
      if (!card) {
        giftCardError = `Gift card "${giftCardNumber}" not found in system`;
        verifiedGiftCard = null;
      } else if (card.status !== 'ACTIVE') {
        giftCardError = `Gift card status is ${card.status.toLowerCase()}`;
        verifiedGiftCard = null;
      } else {
        giftCardError = '';
        verifiedGiftCard = card;
        toast.success(`Gift card verified! Available: ${formatCurrency(card.currentBalance, symbol)}`);
      }
      renderPaymentContent();
    });

    document.querySelectorAll('[data-tender-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        tendered = parseFloat(btn.getAttribute('data-tender-preset'));
        renderPaymentContent();
      });
    });

    document.getElementById('confirm-sale-btn')?.addEventListener('click', () => {
      const method = store.cart.paymentMethod;

      if (method === 'split') {
        launchSplitPayment();
        return;
      }

      const methodError = getMethodError();
      if (methodError) {
        toast.error(methodError);
        renderPaymentContent();
        return;
      }

      const isForeignCash = method === 'cash' && tenderCurrency === 'SECONDARY' && secInfo.enabled;
      const effectiveCashTendered = isForeignCash
        ? Math.round((foreignTender * secInfo.rate) * 100) / 100
        : tendered;
      const cashChange = Math.max(0, Math.round((effectiveCashTendered - total) * 100) / 100);

      const paidDate = new Date().toISOString();
      let payments = [{
        method,
        amount: total,
        currency: isForeignCash ? secInfo.code : 'LOCAL',
        foreignAmount: isForeignCash ? foreignTender : null,
        exchangeRate: isForeignCash ? secInfo.rate : null,
        reference: '',
        notes: isForeignCash ? `Paid in ${secInfo.code} (${secInfo.symbol}${foreignTender})` : '',
        paidAt: paidDate
      }];
      if (method === 'bankTransfer') {
        payments = [{ method, amount: total, reference: bankReference, notes: bankNotes, paidAt: bankDate ? new Date(`${bankDate}T00:00:00`).toISOString() : paidDate }];
      } else if (method === 'giftCard' && verifiedGiftCard) {
        payments = [{ method: 'giftCard', amount: total, reference: verifiedGiftCard.cardNumber, notes: `Gift Card ${verifiedGiftCard.cardNumber}`, paidAt: paidDate }];
      }

      const order = {
        id: generateOrderId(),
        timestamp: paidDate,
        orderType: store.cart.orderType || 'TAKEOUT',
        tableId: store.cart.tableId || null,
        tableName: store.cart.tableName || null,
        deliveryAddress: store.cart.orderType === 'DELIVERY' ? (store.cart.deliveryAddress || '') : null,
        deliveryNotes: store.cart.orderType === 'DELIVERY' ? (store.cart.deliveryNotes || '') : null,
        deliveryFee: store.cart.orderType === 'DELIVERY' ? (calculations.deliveryFee || 0) : 0,
        deliveryStatus: store.cart.orderType === 'DELIVERY' ? 'PENDING_DISPATCH' : null,
        driverId: null,
        driverName: null,
        dispatchedAt: null,
        deliveredAt: null,
        customerName: customer?.name || 'Walk-in Customer',
        customerId: customer?.id || '',
        customerPhone: store.cart.customerPhone || '',
        items: calculations.items.map(i => ({
          productId: i.productId,
          name: i.product?.name || 'Item',
          variantId: i.variantId || null,
          variantName: i.variantName || null,
          qty: i.qty,
          course: i.course || 'MAINS',
          price: i.price,
          total: i.itemTotal,
          modifiers: i.selectedModifiers || [],
          prepNotes: i.prepNotes || ''
        })),
        subtotal: calculations.subtotal,
        discount: calculations.discountAmount,
        tax: calculations.taxAmount,
        serviceCharge: calculations.serviceChargeAmount,
        tip: tipAmount,
        total: total,
        foreignCurrency: isForeignCash ? secInfo.code : (secInfo.enabled ? secInfo.code : null),
        foreignTotal: secInfo.enabled ? parseFloat(store.convertToSecondary(total)) || null : null,
        foreignTender: isForeignCash ? foreignTender : null,
        foreignChange: isForeignCash ? parseFloat(store.convertToSecondary(cashChange)) || 0 : null,
        exchangeRate: secInfo.enabled ? secInfo.rate : null,
        paymentMethod: method,
        payments,
        giftCardNumber: method === 'giftCard' && verifiedGiftCard ? verifiedGiftCard.cardNumber : null,
        giftCardAmountDeducted: method === 'giftCard' && verifiedGiftCard ? Math.min(total, Number(verifiedGiftCard.currentBalance)) : 0,
        giftCardRemainingBalance: method === 'giftCard' && verifiedGiftCard ? Math.max(0, Number(verifiedGiftCard.currentBalance) - total) : null,
        amountTendered: method === 'cash' ? effectiveCashTendered : total,
        change: method === 'cash' ? cashChange : 0,
        counterName: store.settings.counterName || 'Express Register 01',
        outletId: store.settings.activeOutletId || 'outlet-1',
        status: 'NEW',
        isRush: Boolean(store.cart.isRush),
        priorityNotes: store.cart.priorityNotes || null
      };

      store.completeSale(order);
      if (order.paymentMethod === 'cash') {
        thermalHardware.kickDrawer();
      }
      bus.emit(EVENTS.ORDER_CREATED, { order });
      closeBoliModal();
      openReceiptModal(order);
    });
  }

  renderPaymentContent();
}
