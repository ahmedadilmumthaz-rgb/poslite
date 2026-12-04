// BoliFlow POS — Orders History & Delivery Dispatch (Migrated & Enhanced)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { openReceiptModal, openDriverRunSheetModal } from '../utils/printer.js';
import { openRefundModal } from '../../src/modules/pos/refund-modal.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliOrderStatusBadge, BoliPaymentBadge } from '../../src/modules/pos/order-status-badge.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { toast } from '../toast.js';
import { api } from '../api-client.js';

let currentOrdersTab = 'history'; // 'history' | 'dispatch'
let ordersFilter = { q: '', payment: 'all', status: 'all', range: 'all' };
let dispatchFilter = { q: '', status: 'all', driverId: 'all' };

export function renderOrdersComponent(container) {
  const orders = store.orders || [];
  const symbol = store.settings.currencySymbol || '$';

  // Count active delivery orders for tab badge
  const activeDeliveriesCount = orders.filter(o => 
    (o.orderType === 'DELIVERY' || o.deliveryAddress) && 
    o.deliveryStatus !== 'DELIVERED' && 
    o.deliveryStatus !== 'CANCELLED'
  ).length;

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <!-- Top Navigation Tabs -->
      <div class="flex items-center gap-2 border-b border-slate-200 mb-6 pb-3">
        <button id="orders-tab-history-btn" class="px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentOrdersTab === 'history'
            ? 'bg-slate-900 text-white shadow-md'
            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
        }">
          <span>📋</span>
          <span>Sales Orders History</span>
        </button>

        <button id="orders-tab-dispatch-btn" class="px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentOrdersTab === 'dispatch'
            ? 'bg-orange-500 text-white shadow-md'
            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
        }">
          <span>🛵</span>
          <span>Delivery Dispatch &amp; Drivers</span>
          ${activeDeliveriesCount > 0 ? `
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${
              currentOrdersTab === 'dispatch' ? 'bg-white text-orange-600' : 'bg-orange-500 text-white'
            }">
              ${activeDeliveriesCount}
            </span>
          ` : ''}
        </button>
      </div>

      <!-- Tab Content -->
      <div id="orders-subtab-container">
        ${currentOrdersTab === 'history' ? renderHistoryTabHtml(orders, symbol) : renderDispatchTabHtml(orders, symbol)}
      </div>
    </div>
  `;

  // Attach Top Tab Switchers
  document.getElementById('orders-tab-history-btn')?.addEventListener('click', () => {
    currentOrdersTab = 'history';
    renderOrdersComponent(container);
  });
  document.getElementById('orders-tab-dispatch-btn')?.addEventListener('click', () => {
    currentOrdersTab = 'dispatch';
    renderOrdersComponent(container);
  });

  // Attach event listeners based on active tab
  if (currentOrdersTab === 'history') {
    attachHistoryListeners(container);
  } else {
    attachDispatchListeners(container);
  }
}

// ── 1. SALES ORDERS HISTORY TAB ──────────────────────────────────────────────

function renderHistoryTabHtml(orders, symbol) {
  const PAYMENT_FILTERS = [
    { value: 'all', label: 'All Payments' },
    { value: 'cash', label: '💵 Cash' },
    { value: 'card', label: '💳 Card' },
    { value: 'qr', label: '📱 QR Pay' },
    { value: 'bankTransfer', label: '🏦 Bank Transfer' },
    { value: 'account', label: '🧾 Customer Account' },
  ];

  const STATUS_FILTERS = [
    { value: 'all', label: 'All Statuses' },
    { value: 'NEW', label: 'New' },
    { value: 'PREPARING', label: 'Preparing' },
    { value: 'READY', label: 'Ready' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'REFUNDED', label: 'Refunded' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];

  const RANGE_FILTERS = [
    { value: 'all', label: 'All Dates' },
    { value: 'today', label: 'Today' },
    { value: '7d', label: 'Last 7 Days' },
    { value: 'month', label: 'This Month' },
  ];

  const filter = ordersFilter;

  const matchMethod = (method, filterVal) => {
    if (filterVal === 'all') return true;
    if (filterVal === 'account') return method.includes('account');
    if (filterVal === 'bankTransfer') return method.includes('bank');
    if (filterVal === 'qr') return method.includes('qr');
    return method === filterVal;
  };

  const matchRange = (timestamp) => {
    if (filter.range === 'all') return true;
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return false;
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    if (filter.range === 'today') return timestamp.slice(0, 10) === todayStr;
    if (filter.range === '7d') {
      const weekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7);
      return d >= weekAgo && d <= new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    }
    if (filter.range === 'month') return timestamp.slice(0, 7) === todayStr.slice(0, 7);
    return true;
  };

  const q = (filter.q || '').trim().toLowerCase();
  const filteredOrders = orders.filter(o => {
    if (!matchMethod((o.paymentMethod || '').toLowerCase(), filter.payment)) return false;
    if (filter.status !== 'all' && (o.status || 'COMPLETED') !== filter.status) return false;
    if (!matchRange(o.timestamp)) return false;
    if (q) {
      const haystack = `${o.id || ''} ${o.customerName || ''} ${o.counterName || ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const filteredTotal = filteredOrders
    .filter(o => (o.status || 'COMPLETED') !== 'REFUNDED' && (o.status || 'COMPLETED') !== 'CANCELLED')
    .reduce((sum, o) => sum + (o.total || 0), 0);

  const selectedPaymentLabel = PAYMENT_FILTERS.find(f => f.value === filter.payment)?.label || 'All Payments';

  const columns = [
    { key: 'id', label: 'Order ID' },
    { key: 'date', label: 'Date & Time' },
    { key: 'customer', label: 'Customer' },
    { key: 'payment', label: 'Payment' },
    { key: 'total', label: 'Total Amount' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions', align: 'right' }
  ];

  const renderRow = (order) => {
    return BoliTableRow({
      cells: [
        { html: `
          <div>
            <span class="font-extrabold text-slate-900 text-sm">${order.id}</span>
            ${order.orderType === 'DELIVERY' ? `
              <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-100 ml-1">🛵 Delivery</span>
            ` : ''}
          </div>
        ` },
        { html: `<span class="text-xs text-slate-500">${formatDate(order.timestamp)}</span>` },
        { html: `<span class="font-semibold text-slate-800 text-sm">${order.customerName || 'Walk-in Customer'}</span>` },
        { html: BoliPaymentBadge({ method: order.paymentMethod }) },
        { html: `<span class="font-extrabold text-slate-900 text-base">${formatCurrency(order.total, symbol)}</span>` },
        { html: BoliOrderStatusBadge({ status: order.status || 'COMPLETED' }) },
        { align: 'right', html: `
          <div class="flex items-center gap-2 justify-end">
            <button 
              data-reprint-order-id="${order.id}"
              class="px-4 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold text-xs transition inline-flex items-center gap-1.5 border border-orange-200 cursor-pointer"
            >
              <span>🧾</span>
              <span>Receipt</span>
            </button>
            ${(order.status !== 'REFUNDED' && order.status !== 'CANCELLED') ? `
              <button 
                data-refund-order-id="${order.id}"
                class="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition inline-flex items-center gap-1.5 border border-red-200 cursor-pointer"
              >
                <span>↩</span>
                <span>${order.status === 'PARTIALLY_REFUNDED' ? 'Refund More' : 'Refund'}</span>
              </button>
            ` : ''}
          </div>
        `}
      ]
    });
  };

  const selectClass = 'h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:border-orange-500 focus:outline-none cursor-pointer';

  return `
    <div>
      <div class="flex items-center justify-between mb-5">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Sales Orders History</h1>
          <p class="text-slate-400 text-sm mt-0.5">View transactions across all payment types &amp; re-print receipts</p>
        </div>
        <div class="flex items-center gap-4">
          <div class="text-right">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Filtered Orders</div>
            <div class="text-xl font-extrabold text-slate-900">${filteredOrders.length}</div>
          </div>
          <div class="text-right">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Filtered Sales</div>
            <div class="text-xl font-extrabold text-orange-500">${formatCurrency(filteredTotal, symbol)}</div>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-3 mb-5 flex flex-wrap items-center gap-3">
        <div class="relative flex-1 min-w-[200px]">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
          <input 
            id="orders-search-input"
            type="text"
            value="${filter.q || ''}"
            placeholder="Search order ID, customer, counter"
            class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:outline-none"
          />
        </div>
        <select id="orders-payment-filter" class="${selectClass}">
          ${PAYMENT_FILTERS.map(f => `<option value="${f.value}" ${filter.payment === f.value ? 'selected' : ''}>${f.label}</option>`).join('')}
        </select>
        <select id="orders-status-filter" class="${selectClass}">
          ${STATUS_FILTERS.map(f => `<option value="${f.value}" ${filter.status === f.value ? 'selected' : ''}>${f.label}</option>`).join('')}
        </select>
        <select id="orders-range-filter" class="${selectClass}">
          ${RANGE_FILTERS.map(f => `<option value="${f.value}" ${filter.range === f.value ? 'selected' : ''}>${f.label}</option>`).join('')}
        </select>
        ${(filter.payment !== 'all' || filter.status !== 'all' || filter.range !== 'all' || filter.q)
          ? `<button id="orders-clear-filters" class="h-10 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">✕ Clear</button>`
          : ''}
        <span class="text-[11px] font-bold text-slate-400 shrink-0">Showing ${selectedPaymentLabel}</span>
      </div>

      ${BoliTable({ 
        id: 'orders-table',
        columns, 
        rows: filteredOrders, 
        renderRow,
        emptyMessage: 'No sales transactions match your filters.',
        emptyIcon: '📋'
      })}
    </div>
  `;
}

function attachHistoryListeners(container) {
  const bindFilter = (el, key) => {
    el?.addEventListener('change', () => {
      ordersFilter = { ...ordersFilter, [key]: el.value };
      renderOrdersComponent(container);
    });
  };
  bindFilter(document.getElementById('orders-payment-filter'), 'payment');
  bindFilter(document.getElementById('orders-status-filter'), 'status');
  bindFilter(document.getElementById('orders-range-filter'), 'range');

  const searchInput = document.getElementById('orders-search-input');
  if (searchInput) {
    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const cursorStart = searchInput.selectionStart;
        ordersFilter = { ...ordersFilter, q: searchInput.value };
        renderOrdersComponent(container);
        const refocus = document.getElementById('orders-search-input');
        if (refocus) {
          refocus.focus();
          refocus.setSelectionRange(cursorStart, cursorStart);
        }
      }, 200);
    });
  }

  document.getElementById('orders-clear-filters')?.addEventListener('click', () => {
    ordersFilter = { q: '', payment: 'all', status: 'all', range: 'all' };
    renderOrdersComponent(container);
  });

  container.querySelectorAll('[data-reprint-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-reprint-order-id');
      const order = store.orders.find(o => o.id === orderId);
      if (order) openReceiptModal(order);
    });
  });

  container.querySelectorAll('[data-refund-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-refund-order-id');
      const order = store.orders.find(o => o.id === orderId);
      if (!order) return;
      openRefundModal(order, () => {
        renderOrdersComponent(container);
      });
    });
  });
}

// ── 2. DELIVERY DISPATCH & FLEET BOARD ─────────────────────────────────────────

function renderDispatchTabHtml(orders, symbol) {
  const deliveryOrders = orders.filter(o => o.orderType === 'DELIVERY' || o.deliveryAddress);
  const drivers = store.drivers || [];

  // Metrics
  const pendingCount = deliveryOrders.filter(o => !o.deliveryStatus || o.deliveryStatus === 'PENDING_DISPATCH').length;
  const assignedCount = deliveryOrders.filter(o => o.deliveryStatus === 'ASSIGNED').length;
  const transitCount = deliveryOrders.filter(o => o.deliveryStatus === 'OUT_FOR_DELIVERY').length;
  const deliveredCount = deliveryOrders.filter(o => o.deliveryStatus === 'DELIVERED').length;
  const totalDeliveryFees = deliveryOrders.reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0);

  // Filters
  const q = (dispatchFilter.q || '').trim().toLowerCase();
  const filteredDeliveries = deliveryOrders.filter(o => {
    const status = o.deliveryStatus || 'PENDING_DISPATCH';
    if (dispatchFilter.status !== 'all' && status !== dispatchFilter.status) return false;
    if (dispatchFilter.driverId !== 'all') {
      if (dispatchFilter.driverId === 'unassigned' && o.driverId) return false;
      if (dispatchFilter.driverId !== 'unassigned' && o.driverId !== dispatchFilter.driverId) return false;
    }
    if (q) {
      const text = `${o.id || ''} ${o.customerName || ''} ${o.customerPhone || ''} ${o.deliveryAddress || ''} ${o.driverName || ''}`.toLowerCase();
      if (!text.includes(q)) return false;
    }
    return true;
  });

  const columns = [
    { key: 'id', label: 'Order / Time' },
    { key: 'customer', label: 'Recipient & Drop-off' },
    { key: 'items', label: 'Items' },
    { key: 'payment', label: 'Value & Fee' },
    { key: 'driver', label: 'Assigned Courier' },
    { key: 'status', label: 'Dispatch Status' },
    { key: 'actions', label: 'Dispatch Actions', align: 'right' }
  ];

  const renderRow = (order) => {
    const status = order.deliveryStatus || 'PENDING_DISPATCH';
    const hasDriver = !!order.driverName;

    return BoliTableRow({
      cells: [
        { html: `
          <div>
            <span class="font-extrabold text-slate-900 text-sm">${order.id}</span>
            <div class="text-[11px] text-slate-400 font-semibold mt-0.5">${formatDate(order.timestamp)}</div>
          </div>
        `},
        { html: `
          <div class="space-y-0.5">
            <div class="font-extrabold text-slate-900 text-xs">${order.customerName || 'Customer'}</div>
            ${order.customerPhone ? `
              <div class="text-[11px] font-bold text-blue-600">
                <a href="tel:${order.customerPhone}" class="hover:underline">📞 ${order.customerPhone}</a>
              </div>
            ` : ''}
            <div class="text-xs text-slate-600 font-medium max-w-xs truncate" title="${order.deliveryAddress || ''}">
              📍 ${order.deliveryAddress || 'No address specified'}
            </div>
            ${order.deliveryNotes ? `
              <div class="text-[10px] text-amber-800 font-semibold italic max-w-xs truncate" title="${order.deliveryNotes}">
                📝 "${order.deliveryNotes}"
              </div>
            ` : ''}
          </div>
        `},
        { html: `
          <div class="text-xs text-slate-700 font-medium max-w-[200px] truncate" title="${(order.items || []).map(i => `${i.qty}x ${i.name}`).join(', ')}">
            ${(order.items || []).map(i => `<span class="font-bold text-slate-900">${i.qty}x</span> ${i.name}`).join(', ')}
          </div>
        `},
        { html: `
          <div>
            <div class="font-extrabold text-slate-900 text-sm">${formatCurrency(order.total, symbol)}</div>
            <div class="text-[11px] font-bold text-orange-600 mt-0.5">Fee: ${formatCurrency(order.deliveryFee || 0, symbol)}</div>
            <div class="mt-1">${BoliPaymentBadge({ method: order.paymentMethod })}</div>
          </div>
        `},
        { html: `
          <div>
            ${hasDriver ? `
              <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200">
                <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span class="font-black text-xs text-slate-800">${order.driverName}</span>
              </div>
            ` : `
              <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                ⚠️ Unassigned
              </span>
            `}
          </div>
        `},
        { html: renderDeliveryStatusBadge(status) },
        { align: 'right', html: `
          <div class="flex items-center gap-1.5 justify-end">
            ${(status === 'PENDING_DISPATCH' || status === 'ASSIGNED') ? `
              <button 
                data-assign-driver-id="${order.id}" 
                class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition border border-blue-200 cursor-pointer"
                title="Assign or reassign fleet driver"
              >
                🛵 Driver
              </button>
            ` : ''}
            ${status === 'ASSIGNED' ? `
              <button 
                data-dispatch-order-id="${order.id}" 
                class="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition shadow-sm cursor-pointer"
                title="Mark package departed with courier"
              >
                🚀 Dispatch
              </button>
            ` : ''}
            ${status === 'OUT_FOR_DELIVERY' ? `
              <button 
                data-deliver-order-id="${order.id}" 
                class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm cursor-pointer"
                title="Confirm delivery completion"
              >
                ✓ Delivered
              </button>
            ` : ''}
            <button 
              data-run-sheet-order-id="${order.id}" 
              class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition border border-slate-200 cursor-pointer"
              title="Print Driver Run Sheet Manifest"
            >
              🖨️ Manifest
            </button>
          </div>
        `}
      ]
    });
  };

  const selectClass = 'h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:border-orange-500 focus:outline-none cursor-pointer';

  return `
    <div>
      <!-- Header & Stats Cards -->
      <div class="flex items-center justify-between mb-5">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>🛵</span> <span>Delivery Dispatch &amp; Driver Fleet</span>
          </h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage delivery couriers, package dispatch progress &amp; printable driver manifests</p>
        </div>
      </div>

      <!-- Metric Summary Cards -->
      <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div class="text-[11px] font-black uppercase text-amber-700 tracking-wider">⏳ Pending Dispatch</div>
          <div class="text-2xl font-black text-amber-900 mt-1">${pendingCount}</div>
        </div>
        <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div class="text-[11px] font-black uppercase text-blue-700 tracking-wider">🛵 Driver Assigned</div>
          <div class="text-2xl font-black text-blue-900 mt-1">${assignedCount}</div>
        </div>
        <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div class="text-[11px] font-black uppercase text-purple-700 tracking-wider">🚀 Out for Delivery</div>
          <div class="text-2xl font-black text-purple-900 mt-1">${transitCount}</div>
        </div>
        <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div class="text-[11px] font-black uppercase text-emerald-700 tracking-wider">✓ Delivered</div>
          <div class="text-2xl font-black text-emerald-900 mt-1">${deliveredCount}</div>
        </div>
        <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs col-span-2 md:col-span-1">
          <div class="text-[11px] font-black uppercase text-slate-500 tracking-wider">💵 Delivery Fees</div>
          <div class="text-2xl font-black text-slate-900 mt-1">${formatCurrency(totalDeliveryFees, symbol)}</div>
        </div>
      </div>

      <!-- Filter Controls -->
      <div class="bg-white rounded-2xl border border-slate-200 p-3 mb-5 flex flex-wrap items-center gap-3">
        <div class="relative flex-1 min-w-[200px]">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
          <input 
            id="dispatch-search-input"
            type="text"
            value="${dispatchFilter.q || ''}"
            placeholder="Search order ID, recipient, address, driver, phone"
            class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:outline-none"
          />
        </div>

        <select id="dispatch-status-filter" class="${selectClass}">
          <option value="all" ${dispatchFilter.status === 'all' ? 'selected' : ''}>All Delivery Statuses</option>
          <option value="PENDING_DISPATCH" ${dispatchFilter.status === 'PENDING_DISPATCH' ? 'selected' : ''}>⏳ Pending Dispatch</option>
          <option value="ASSIGNED" ${dispatchFilter.status === 'ASSIGNED' ? 'selected' : ''}>🛵 Driver Assigned</option>
          <option value="OUT_FOR_DELIVERY" ${dispatchFilter.status === 'OUT_FOR_DELIVERY' ? 'selected' : ''}>🚀 Out for Delivery</option>
          <option value="DELIVERED" ${dispatchFilter.status === 'DELIVERED' ? 'selected' : ''}>✓ Delivered</option>
          <option value="CANCELLED" ${dispatchFilter.status === 'CANCELLED' ? 'selected' : ''}>✕ Cancelled</option>
        </select>

        <select id="dispatch-driver-filter" class="${selectClass}">
          <option value="all" ${dispatchFilter.driverId === 'all' ? 'selected' : ''}>All Couriers</option>
          <option value="unassigned" ${dispatchFilter.driverId === 'unassigned' ? 'selected' : ''}>⚠️ Unassigned Only</option>
          ${drivers.map(d => `<option value="${d.id}" ${dispatchFilter.driverId === d.id ? 'selected' : ''}>👤 ${d.name}</option>`).join('')}
        </select>

        ${(dispatchFilter.status !== 'all' || dispatchFilter.driverId !== 'all' || dispatchFilter.q) ? `
          <button id="dispatch-clear-filters" class="h-10 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">
            ✕ Clear
          </button>
        ` : ''}

        <span class="text-[11px] font-bold text-slate-400 shrink-0">Showing ${filteredDeliveries.length} delivery packages</span>
      </div>

      <!-- Deliveries Table -->
      ${BoliTable({
        id: 'dispatch-table',
        columns,
        rows: filteredDeliveries,
        renderRow,
        emptyMessage: 'No delivery orders match your filters. Switch order mode to Delivery Partner at checkout to dispatch orders.',
        emptyIcon: '🛵'
      })}
    </div>
  `;
}

function renderDeliveryStatusBadge(status) {
  switch (status) {
    case 'ASSIGNED':
      return `<span class="px-2.5 py-1 rounded-xl font-black text-[11px] bg-blue-100 text-blue-800 border border-blue-200">🛵 Driver Assigned</span>`;
    case 'OUT_FOR_DELIVERY':
      return `<span class="px-2.5 py-1 rounded-xl font-black text-[11px] bg-purple-100 text-purple-800 border border-purple-200">🚀 In Transit</span>`;
    case 'DELIVERED':
      return `<span class="px-2.5 py-1 rounded-xl font-black text-[11px] bg-emerald-100 text-emerald-800 border border-emerald-200">✓ Delivered</span>`;
    case 'CANCELLED':
      return `<span class="px-2.5 py-1 rounded-xl font-black text-[11px] bg-red-100 text-red-800 border border-red-200">✕ Cancelled</span>`;
    case 'PENDING_DISPATCH':
    default:
      return `<span class="px-2.5 py-1 rounded-xl font-black text-[11px] bg-amber-100 text-amber-800 border border-amber-200">⏳ Pending Driver</span>`;
  }
}

function attachDispatchListeners(container) {
  const statusFilter = document.getElementById('dispatch-status-filter');
  statusFilter?.addEventListener('change', () => {
    dispatchFilter.status = statusFilter.value;
    renderOrdersComponent(container);
  });

  const driverFilter = document.getElementById('dispatch-driver-filter');
  driverFilter?.addEventListener('change', () => {
    dispatchFilter.driverId = driverFilter.value;
    renderOrdersComponent(container);
  });

  const searchInput = document.getElementById('dispatch-search-input');
  if (searchInput) {
    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const cursorStart = searchInput.selectionStart;
        dispatchFilter.q = searchInput.value;
        renderOrdersComponent(container);
        const refocus = document.getElementById('dispatch-search-input');
        if (refocus) {
          refocus.focus();
          refocus.setSelectionRange(cursorStart, cursorStart);
        }
      }, 200);
    });
  }

  document.getElementById('dispatch-clear-filters')?.addEventListener('click', () => {
    dispatchFilter = { q: '', status: 'all', driverId: 'all' };
    renderOrdersComponent(container);
  });

  // Assign Driver button
  container.querySelectorAll('[data-assign-driver-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-assign-driver-id');
      const order = store.orders.find(o => o.id === orderId);
      if (order) {
        openAssignDriverModal(order, () => {
          renderOrdersComponent(container);
        });
      }
    });
  });

  // Out for Delivery button
  container.querySelectorAll('[data-dispatch-order-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orderId = btn.getAttribute('data-dispatch-order-id');
      await store.updateDeliveryStatus(orderId, {
        deliveryStatus: 'OUT_FOR_DELIVERY',
        dispatchedAt: new Date().toISOString()
      });
      toast.success(`Order ${orderId} marked OUT FOR DELIVERY 🛵`);
      renderOrdersComponent(container);
    });
  });

  // Mark Delivered button
  container.querySelectorAll('[data-deliver-order-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orderId = btn.getAttribute('data-deliver-order-id');
      await store.updateDeliveryStatus(orderId, {
        deliveryStatus: 'DELIVERED',
        deliveredAt: new Date().toISOString()
      });
      toast.success(`Order ${orderId} marked DELIVERED ✓`);
      renderOrdersComponent(container);
    });
  });

  // Driver Run Sheet Manifest button
  container.querySelectorAll('[data-run-sheet-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-run-sheet-order-id');
      const order = store.orders.find(o => o.id === orderId);
      if (order) {
        openDriverRunSheetModal(order);
      }
    });
  });
}

// ── 3. ASSIGN DRIVER MODAL ───────────────────────────────────────────────────

function openAssignDriverModal(order, onAssigned) {
  const drivers = store.drivers || [];
  let selectedDriverId = order.driverId || (drivers[0]?.id || '');

  const content = `
    <div class="space-y-4">
      <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1">
        <div class="flex justify-between font-extrabold text-slate-900">
          <span>Order #: ${order.id}</span>
          <span class="text-orange-600">${formatCurrency(order.total, store.settings.currencySymbol || '$')}</span>
        </div>
        <div class="text-slate-700 font-bold">Recipient: ${order.customerName || 'Customer'} ${order.customerPhone ? `(${order.customerPhone})` : ''}</div>
        <div class="text-slate-600">📍 ${order.deliveryAddress || 'No address provided'}</div>
        ${order.deliveryNotes ? `<div class="text-amber-800 italic">📝 "${order.deliveryNotes}"</div>` : ''}
      </div>

      <div>
        <label class="block text-xs font-black uppercase text-slate-700 mb-2">Select Fleet Courier / Driver</label>
        <div class="space-y-2 max-h-56 overflow-y-auto">
          ${drivers.map(drv => {
            const isSelected = drv.id === selectedDriverId;
            return `
              <label class="flex items-center justify-between p-3 rounded-2xl border-2 transition cursor-pointer ${
                isSelected ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-500/10' : 'border-slate-200 hover:bg-slate-50'
              }">
                <div class="flex items-center gap-3">
                  <input type="radio" name="driver-radio-option" value="${drv.id}" ${isSelected ? 'checked' : ''} class="w-4 h-4 text-orange-600 focus:ring-orange-500 cursor-pointer" />
                  <div>
                    <div class="font-extrabold text-slate-900 text-xs">${drv.name}</div>
                    <div class="text-[11px] text-slate-500">${drv.vehicle || 'Vehicle'} • ${drv.phone}</div>
                  </div>
                </div>
                <span class="text-[10px] font-black px-2 py-0.5 rounded-full ${drv.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">
                  ${drv.status || 'AVAILABLE'}
                </span>
              </label>
            `;
          }).join('')}
        </div>
      </div>

      <div class="pt-2 border-t border-slate-200">
        <label class="block text-[11px] font-bold text-slate-600 mb-1">— Or Assign Custom / 3rd-Party Courier —</label>
        <input 
          id="custom-driver-input" 
          type="text" 
          placeholder="e.g. DoorDash Courier, UberEats, Self-delivery..." 
          class="w-full h-10 px-3 text-xs font-semibold rounded-xl border border-slate-200 focus:border-orange-500 focus:outline-none"
        />
      </div>
    </div>
  `;

  const footer = `
    <div class="flex gap-2">
      <button id="cancel-assign-driver-btn" class="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition cursor-pointer">
        Cancel
      </button>
      <button id="confirm-assign-driver-btn" class="flex-1 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs transition shadow-md cursor-pointer">
        Assign Driver &amp; Mark Assigned
      </button>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'assign-driver-modal',
    title: 'Assign Delivery Courier',
    content,
    footer,
    size: 'sm'
  });

  setTimeout(() => {
    document.querySelectorAll('input[name="driver-radio-option"]').forEach(r => {
      r.addEventListener('change', (e) => {
        selectedDriverId = e.target.value;
        const customInput = document.getElementById('custom-driver-input');
        if (customInput) customInput.value = '';
      });
    });

    document.getElementById('cancel-assign-driver-btn')?.addEventListener('click', closeBoliModal);

    document.getElementById('confirm-assign-driver-btn')?.addEventListener('click', async () => {
      const customVal = document.getElementById('custom-driver-input')?.value.trim();
      let assignedDriverId = null;
      let assignedDriverName = '';

      if (customVal) {
        assignedDriverId = `custom-${Date.now()}`;
        assignedDriverName = customVal;
      } else {
        const found = drivers.find(d => d.id === selectedDriverId);
        if (found) {
          assignedDriverId = found.id;
          assignedDriverName = found.name;
        }
      }

      if (!assignedDriverName) {
        toast.error('Please select or specify a driver');
        return;
      }

      await store.updateDeliveryStatus(order.id, {
        deliveryStatus: 'ASSIGNED',
        driverId: assignedDriverId,
        driverName: assignedDriverName
      });

      toast.success(`Assigned ${assignedDriverName} to order ${order.id}`);
      closeBoliModal();
      if (onAssigned) onAssigned();
    });
  }, 0);
}
