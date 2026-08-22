// BoliFlow POS — Checkout Sidebar (Migrated)
// Uses BoliDesign System components. Integrates split payments.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { openReceiptModal } from '../utils/printer.js';
import { generateOrderId } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliCartItem } from '../../src/modules/pos/cart-item.js';
import { BoliPaymentMethodGrid } from '../../src/modules/pos/payment-method.js';
import { BoliOrderSummary, BoliDiscountPicker } from '../../src/modules/pos/order-summary.js';
import { BoliCustomerSelector, BoliCustomerPhone } from '../../src/modules/pos/customer-selector.js';
import { openSplitPaymentModal } from '../../src/modules/pos/split-payment.js';
import { holdOrders } from '../../src/modules/pos/hold-orders.js';
import { permissions } from '../../src/core/permissions.js';

export function renderCheckoutSidebar(container) {
  const calculations = store.getCartCalculations();
  const customers = store.customers;
  const symbol = store.settings.currencySymbol || '$';
  const cart = store.cart;
  const orderType = cart.orderType || 'TAKEOUT';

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

  // Order summary using BoliDesign component
  const orderSummaryHtml = BoliOrderSummary({ 
    calculations, 
    currencySymbol: symbol, 
    taxRate: store.settings.taxRate 
  });

  // Discount picker using BoliDesign component
  const discountPickerHtml = BoliDiscountPicker({ 
    discountValue: cart.discountValue, 
    discountType: cart.discountType 
  });

  // Payment methods using BoliDesign component
  const paymentGridHtml = BoliPaymentMethodGrid({ selectedMethod: cart.paymentMethod });

  // Hold Orders button (permission-gated)
  const holdButtonHtml = permissions.can('hold_orders') ? `
    <button 
      id="hold-current-order-btn"
      class="w-full h-11 rounded-2xl border-2 border-dashed border-amber-300 hover:border-amber-400 bg-amber-50/50 hover:bg-amber-50 text-amber-700 font-bold text-xs transition flex items-center justify-center gap-2"
    >
      <span>📋</span>
      <span>Hold This Order</span>
    </button>
  ` : '';

  // Split payment button (permission-gated)
  const splitPaymentHtml = permissions.can('split_payments') ? `
    <button 
      id="split-payment-btn"
      class="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
    >
      💳 Split Payment
    </button>
  ` : '';

  container.innerHTML = `
    <aside class="w-full lg:w-[420px] bg-white border-l border-slate-100 flex flex-col h-full shrink-0 shadow-xl lg:shadow-none">
      <!-- SIDEBAR HEADER -->
      <div class="p-5 border-b border-slate-100 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button id="close-mobile-cart-btn" class="lg:hidden w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold flex items-center justify-center text-sm transition shrink-0" title="Close Cart">✕</button>
          <div>
            <h2 class="text-xl font-extrabold text-slate-900 tracking-tight">Current Order</h2>
            <span class="text-xs font-bold text-orange-600">Mode: ${orderType === 'DINE_IN' ? '🍽️ Dine-In' : orderType === 'DELIVERY' ? '🛵 Delivery' : '🛍️ Takeout'}</span>
          </div>
        </div>
        ${BoliButton({ 
          id: 'clear-cart-btn', 
          variant: 'iconDanger', 
          icon: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>'
        })}
      </div>

      <!-- CUSTOMER & CONTACT -->
      <div class="px-5 py-3 bg-slate-50/50 border-b border-slate-100 space-y-2">
        ${customerSelectorHtml}
        ${phoneHtml}
      </div>

      <!-- CART ITEMS -->
      <div class="flex-1 overflow-y-auto px-5 py-3 space-y-2.5">
        ${itemsHtml}
      </div>

      <!-- TOTALS & ACTIONS -->
      <div class="border-t border-slate-100 p-5 bg-slate-50/30">
        ${discountPickerHtml}
        ${orderSummaryHtml}

        <!-- PAYMENT GRID -->
        <div class="mt-4">
          ${paymentGridHtml}
        </div>

        <!-- SPLIT PAYMENT -->
        <div class="mt-3">
          ${splitPaymentHtml}
        </div>

        <!-- HOLD ORDER -->
        <div class="mt-3">
          ${holdButtonHtml}
        </div>

        <!-- PAY CTA -->
        ${BoliButton({ 
          id: 'continue-payment-btn', 
          label: 'Send to Kitchen & Pay', 
          variant: 'primary', 
          iconRight: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>',
          disabled: calculations.items.length === 0,
          className: 'w-full mt-4'
        })}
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

  // Payment method selection
  container.querySelectorAll('[data-payment-method]').forEach(btn => {
    btn.addEventListener('click', () => {
      const method = btn.getAttribute('data-payment-method');
      store.setPaymentMethod(method);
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

  // Split payment button
  document.getElementById('split-payment-btn')?.addEventListener('click', () => {
    const total = calculations.grandTotal;
    const customer = store.customers.find(c => c.id === store.cart.customerId) || { name: 'Walk-in Customer' };
    openSplitPaymentModal({
      total,
      symbol,
      onConfirm: (payments) => {
        const order = {
          id: generateOrderId(),
          timestamp: new Date().toISOString(),
          orderType: store.cart.orderType || 'TAKEOUT',
          customerName: customer.name,
          customerPhone: store.cart.customerPhone || '',
          items: calculations.items.map(i => ({
            name: i.product?.name || 'Item',
            qty: i.qty,
            price: i.price,
            total: i.itemTotal,
            modifiers: i.selectedModifiers || [],
            prepNotes: i.prepNotes || ''
          })),
          subtotal: calculations.subtotal,
          discount: calculations.discountAmount,
          tax: calculations.taxAmount,
          total: calculations.grandTotal,
          paymentMethod: 'SPLIT',
          payments: payments,
          amountTendered: calculations.grandTotal,
          change: 0,
          counterName: store.settings.counterName || 'Express Register 01',
          outletId: store.settings.activeOutletId || 'outlet-1',
          status: 'NEW'
        };

        store.completeSale(order);
        bus.emit(EVENTS.ORDER_CREATED, { order });
        closeBoliModal();
        openReceiptModal(order);
      }
    });
  });

  // Hold current order
  document.getElementById('hold-current-order-btn')?.addEventListener('click', () => {
    if (store.cart.items.length === 0) return;
    const label = prompt('Enter a label for this held order (e.g. "Table 3"):', '');
    if (label !== null) {
      holdOrders.holdOrder(store.cart, label);
      store.clearCart();
      bus.emit(EVENTS.CART_CLEARED, { held: true });
    }
  });

  // Continue to payment
  document.getElementById('continue-payment-btn')?.addEventListener('click', () => {
    openPaymentModal();
  });
}

function openPaymentModal() {
  const calculations = store.getCartCalculations();
  const symbol = store.settings.currencySymbol || '$';
  const customer = store.customers.find(c => c.id === store.cart.customerId) || { name: 'Walk-in Customer' };
  const total = calculations.grandTotal;
  const orderType = store.cart.orderType || 'TAKEOUT';

  let tendered = total;

  function renderPaymentContent() {
    const change = Math.max(0, Math.round((tendered - total) * 100) / 100);

    const paymentMethodsHtml = BoliButton({ id: 'modal-pay-cash', label: '💵 Cash', variant: store.cart.paymentMethod === 'cash' ? 'primary' : 'secondary', className: 'h-12' })
      + BoliButton({ id: 'modal-pay-card', label: '💳 Card', variant: store.cart.paymentMethod === 'card' ? 'primary' : 'secondary', className: 'h-12' })
      + BoliButton({ id: 'modal-pay-qr', label: '📱 QR Code', variant: store.cart.paymentMethod === 'qr' ? 'primary' : 'secondary', className: 'h-12' });

    const cashInputHtml = store.cart.paymentMethod === 'cash' ? `
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Cash Tendered</label>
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
          <button data-tender-preset="${total}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">Exact</button>
          <button data-tender-preset="${Math.ceil(total)}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}${Math.ceil(total)}</button>
          <button data-tender-preset="${Math.ceil(total / 10) * 10 || 10}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}${Math.ceil(total / 10) * 10 || 10}</button>
          <button data-tender-preset="50" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}50</button>
        </div>
        <div class="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-between">
          <span class="text-xs font-bold text-emerald-800 uppercase tracking-wider">Change to return:</span>
          <span class="text-2xl font-extrabold text-emerald-600">${formatCurrency(change, symbol)}</span>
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

    const content = `
      <div class="my-5 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-6 text-center shadow-lg relative overflow-hidden">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-widest">Total Amount Due</div>
        <div class="text-4xl font-black text-orange-400 mt-1">${formatCurrency(total, symbol)}</div>
        <div class="text-[11px] text-slate-400 mt-2">${calculations.items.length} item line(s) • KDS ticket will be printed automatically</div>
      </div>
      <div class="space-y-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Select Payment Tender</label>
          <div class="grid grid-cols-3 gap-3">
            <button data-modal-pay-type="cash" class="h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 ${store.cart.paymentMethod === 'cash' ? 'border-orange-500 bg-orange-50 text-orange-600' : 'border-slate-200 text-slate-700'}">💵 Cash</button>
            <button data-modal-pay-type="card" class="h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 ${store.cart.paymentMethod === 'card' ? 'border-orange-500 bg-orange-50 text-orange-600' : 'border-slate-200 text-slate-700'}">💳 Card</button>
            <button data-modal-pay-type="qr" class="h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 ${store.cart.paymentMethod === 'qr' ? 'border-orange-500 bg-orange-50 text-orange-600' : 'border-slate-200 text-slate-700'}">📱 QR Code</button>
          </div>
        </div>
        ${cashInputHtml}
        ${cardHtml}
        ${qrHtml}
      </div>
    `;

    const footer = `
      <div class="flex gap-3">
        ${BoliButton({ id: 'cancel-payment-btn', label: 'Cancel', variant: 'secondary' })}
        ${BoliButton({ 
          id: 'confirm-sale-btn', 
          label: 'Submit Ticket to Kitchen', 
          variant: 'primary', 
          icon: '👨‍🍳',
          disabled: store.cart.paymentMethod === 'cash' && tendered < total,
          className: 'flex-1'
        })}
      </div>
    `;

    openBoliModal({
      id: 'payment-modal',
      title: 'Checkout & Pay',
      content,
      size: 'md'
    });

    // Add footer
    setTimeout(() => {
      const modal = document.getElementById('payment-modal');
      if (modal) {
        const footerDiv = document.createElement('div');
        footerDiv.className = 'px-6 py-4 border-t border-slate-100';
        footerDiv.innerHTML = footer;
        modal.querySelector('.bg-white').appendChild(footerDiv);
        attachPaymentListeners();
      }
    }, 0);
  }

  function attachPaymentListeners() {
    document.getElementById('cancel-payment-btn')?.addEventListener('click', closeBoliModal);

    document.querySelectorAll('[data-modal-pay-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const payType = btn.getAttribute('data-modal-pay-type');
        store.setPaymentMethod(payType);
        renderPaymentContent();
      });
    });

    const cashInput = document.getElementById('cash-tendered-input');
    if (cashInput) {
      cashInput.addEventListener('input', (e) => {
        tendered = parseFloat(e.target.value) || 0;
        const confirmBtn = document.getElementById('confirm-sale-btn');
        if (confirmBtn) {
          if (tendered < total) {
            confirmBtn.disabled = true;
            confirmBtn.classList.add('opacity-50');
          } else {
            confirmBtn.disabled = false;
            confirmBtn.classList.remove('opacity-50');
          }
        }
      });
    }

    document.querySelectorAll('[data-tender-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        tendered = parseFloat(btn.getAttribute('data-tender-preset'));
        renderPaymentContent();
      });
    });

    document.getElementById('confirm-sale-btn')?.addEventListener('click', () => {
      const order = {
        id: generateOrderId(),
        timestamp: new Date().toISOString(),
        orderType: store.cart.orderType || 'TAKEOUT',
        customerName: customer.name,
        customerPhone: store.cart.customerPhone || '',
        items: calculations.items.map(i => ({
          name: i.product?.name || 'Item',
          qty: i.qty,
          price: i.price,
          total: i.itemTotal,
          modifiers: i.selectedModifiers || [],
          prepNotes: i.prepNotes || ''
        })),
        subtotal: calculations.subtotal,
        discount: calculations.discountAmount,
        tax: calculations.taxAmount,
        total: calculations.grandTotal,
        paymentMethod: store.cart.paymentMethod,
        amountTendered: tendered,
        change: Math.max(0, Math.round((tendered - total) * 100) / 100),
        counterName: store.settings.counterName || 'Express Register 01',
        outletId: store.settings.activeOutletId || 'outlet-1',
        status: 'NEW'
      };

      store.completeSale(order);
      bus.emit(EVENTS.ORDER_CREATED, { order });
      closeBoliModal();
      openReceiptModal(order);
    });
  }

  renderPaymentContent();
}
