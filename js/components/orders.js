// BoliFlow POS — Orders History (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { openReceiptModal } from '../utils/printer.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliOrderStatusBadge, BoliPaymentBadge } from '../../src/modules/pos/order-status-badge.js';
import { api } from '../api-client.js';

export function renderOrdersComponent(container) {
  const orders = store.orders;
  const symbol = store.settings.currencySymbol || '$';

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
    const isCompleted = order.status === 'COMPLETED' || order.status === 'NEW' || order.status === 'PREPARING' || order.status === 'READY';
    const isRefunded = order.status === 'REFUNDED';
    
    return BoliTableRow({
      cells: [
        { html: `<span class="font-extrabold text-slate-900 text-sm">${order.id}</span>` },
        { html: `<span class="text-xs text-slate-500">${formatDate(order.timestamp)}</span>` },
        { html: `<span class="font-semibold text-slate-800 text-sm">${order.customerName || 'Walk-in Customer'}</span>` },
        { html: BoliPaymentBadge({ method: order.paymentMethod }) },
        { html: `<span class="font-extrabold text-slate-900 text-base">${formatCurrency(order.total, symbol)}</span>` },
        { html: BoliOrderStatusBadge({ status: order.status || 'COMPLETED' }) },
        { align: 'right', html: `
          <div class="flex items-center gap-2 justify-end">
            <button 
              data-reprint-order-id="${order.id}"
              class="px-4 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold text-xs transition inline-flex items-center gap-1.5 border border-orange-200"
            >
              <span>🧾</span>
              <span>Receipt</span>
            </button>
            ${isCompleted && !isRefunded ? `
              <button 
                data-refund-order-id="${order.id}"
                class="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition inline-flex items-center gap-1.5 border border-red-200"
              >
                <span>↩</span>
                <span>Refund</span>
              </button>
            ` : ''}
          </div>
        `}
      ]
    });
  };

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Sales Orders History</h1>
          <p class="text-slate-400 text-sm mt-0.5">View completed sales transactions & re-print receipt</p>
        </div>
      </div>

      ${BoliTable({ 
        id: 'orders-table',
        columns, 
        rows: orders, 
        renderRow,
        emptyMessage: 'No completed sales transactions yet.',
        emptyIcon: '📋'
      })}
    </div>
  `;

  container.querySelectorAll('[data-reprint-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-reprint-order-id');
      const order = store.orders.find(o => o.id === orderId);
      if (order) openReceiptModal(order);
    });
  });

  container.querySelectorAll('[data-refund-order-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orderId = btn.getAttribute('data-refund-order-id');
      const order = store.orders.find(o => o.id === orderId);
      if (!order) return;
      
      if (!confirm(`Refund order ${order.id} for ${formatCurrency(order.total, symbol)}?`)) return;
      
      try {
        if (api.getToken() && api.isOnline()) {
          await api.refundOrder(orderId);
        }
        order.status = 'REFUNDED';
        store.lsSave('boliflow_orders', store.orders);
        store.notify();
        alert('Order refunded successfully.');
      } catch (err) {
        alert('Refund failed: ' + err.message);
      }
    });
  });
}
