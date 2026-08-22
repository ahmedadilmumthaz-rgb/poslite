// BoliFlow POS — Reports Analytics (Migrated)
// Uses BoliDesign System components. Chart.js for visualizations.
// Fetches data from backend API; falls back to local store.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliButton } from '../../src/ui/button.js';
import { api } from '../api-client.js';
import { openExportReportsModal } from '../utils/exporter.js';

export function renderReportsComponent(container) {
  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 flex items-center justify-center">
      <div class="text-center">
        <div class="w-10 h-10 rounded-2xl bg-orange-100 text-orange-500 flex items-center justify-center text-xl mx-auto mb-3 animate-pulse">📊</div>
        <p class="text-sm text-slate-500 font-semibold">Loading reports...</p>
      </div>
    </div>
  `;

  loadReportData()
    .then(data => renderReportUI(container, data))
    .catch(err => {
      console.warn('[Reports] Load failed, rendering with local data:', err);
      renderReportUI(container, getLocalReportData());
    });
}

async function loadReportData() {
  const symbol = store.settings.currencySymbol || '$';

  // Try API first (with 5s timeout)
  if (api.getToken() && api.isOnline()) {
    try {
      const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
      const apiCalls = Promise.all([
        api.getDailySales(),
        api.getTopProducts(),
        api.getRevenueByType(),
        api.getPaymentBreakdown(),
      ]);
      const [dailySales, topProducts, revenueByType, paymentBreakdown] = await Promise.race([apiCalls, timeout(5000)]);

      // Guard: if API has no orders but local store does (unsynced), prefer local
      const hasLocalOrders = (store.orders || []).length > 0;
      const apiHasOrders = (dailySales?.orderCount || 0) > 0 || (topProducts || []).length > 0;
      if (!apiHasOrders && hasLocalOrders) {
        throw new Error('API returned no orders; using local data');
      }

      return {
        symbol,
        summary: {
          totalRevenue: dailySales.totalRevenue || 0,
          orderCount: dailySales.orderCount || 0,
          cashSales: dailySales.cashSales || 0,
          cardSales: dailySales.cardSales || 0,
          qrSales: dailySales.qrSales || 0,
          avgTicket: dailySales.avgTicket || 0,
          totalDiscount: 0,
          totalTax: 0,
          netSales: dailySales.totalRevenue || 0,
        },
        topProducts: (topProducts || []).slice(0, 5).map(p => ({
          name: p.product?.name || 'Unknown',
          qty: p.totalQuantity || 0,
          revenue: p.totalRevenue || 0,
        })),
        revenueByType: revenueByType || [],
        paymentBreakdown: paymentBreakdown || [],
      };
    } catch (err) {
      console.warn('Reports API failed, falling back to local store:', err);
    }
  }

  // Fallback: local store
  const summary = store.getDailySalesSummary();
  const orders = store.orders;

  const productSalesMap = {};
  const modifierSalesMap = {};

  orders.forEach(o => {
    (o.items || []).forEach(item => {
      if (!productSalesMap[item.name]) {
        productSalesMap[item.name] = { name: item.name, qty: 0, revenue: 0 };
      }
      productSalesMap[item.name].qty += item.qty;
      productSalesMap[item.name].revenue += item.total;

      (item.modifiers || []).forEach(mod => {
        if (!modifierSalesMap[mod.name]) {
          modifierSalesMap[mod.name] = { name: mod.name, count: 0, revenue: 0 };
        }
        modifierSalesMap[mod.name].count += 1;
        modifierSalesMap[mod.name].revenue += (mod.price || 0);
      });
    });
  });

  const topProducts = Object.values(productSalesMap)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  const revenueByType = [
    { orderType: 'TAKEOUT', revenue: orders.filter(o => o.orderType === 'TAKEOUT').reduce((s, o) => s + (o.total || 0), 0) },
    { orderType: 'DINE_IN', revenue: orders.filter(o => o.orderType === 'DINE_IN').reduce((s, o) => s + (o.total || 0), 0) },
    { orderType: 'DELIVERY', revenue: orders.filter(o => o.orderType === 'DELIVERY').reduce((s, o) => s + (o.total || 0), 0) },
  ];

  const paymentBreakdown = [
    { method: 'CASH', total: summary.cashSales },
    { method: 'CARD', total: summary.cardSales },
    { method: 'QR_PAY', total: summary.qrSales },
  ];

  return { symbol, summary, topProducts, revenueByType, paymentBreakdown };
}

function getLocalReportData() {
  const symbol = store.settings.currencySymbol || '$';
  const summary = store.getDailySalesSummary();
  const orders = store.orders;

  const productSalesMap = {};
  orders.forEach(o => {
    (o.items || []).forEach(item => {
      if (!productSalesMap[item.name]) {
        productSalesMap[item.name] = { name: item.name, qty: 0, revenue: 0 };
      }
      productSalesMap[item.name].qty += item.qty;
      productSalesMap[item.name].revenue += item.total;
    });
  });

  const topProducts = Object.values(productSalesMap).sort((a, b) => b.qty - a.qty).slice(0, 5);
  const revenueByType = [
    { orderType: 'TAKEOUT', revenue: orders.filter(o => o.orderType === 'TAKEOUT').reduce((s, o) => s + (o.total || 0), 0) },
    { orderType: 'DINE_IN', revenue: orders.filter(o => o.orderType === 'DINE_IN').reduce((s, o) => s + (o.total || 0), 0) },
    { orderType: 'DELIVERY', revenue: orders.filter(o => o.orderType === 'DELIVERY').reduce((s, o) => s + (o.total || 0), 0) },
  ];
  const paymentBreakdown = [
    { method: 'CASH', total: summary.cashSales },
    { method: 'CARD', total: summary.cardSales },
    { method: 'QR_PAY', total: summary.qrSales },
  ];

  return { symbol, summary, topProducts, revenueByType, paymentBreakdown };
}

function renderReportUI(container, data) {
  const { symbol, summary, topProducts, revenueByType, paymentBreakdown } = data;
  const takeoutVal = (revenueByType.find(r => r.orderType === 'TAKEOUT') || {}).revenue || 0;
  const takeoutPercent = summary.totalRevenue > 0 ? Math.round((takeoutVal / summary.totalRevenue) * 100) : 0;
  const avgTicket = summary.orderCount > 0 ? formatCurrency(summary.totalRevenue / summary.orderCount, symbol) : formatCurrency(0, symbol);

  const topProductsRows = topProducts.map((p, idx) => `
    <tr class="border-b border-slate-100 text-sm">
      <td class="py-3 font-bold text-slate-700">#${idx + 1} ${p.name}</td>
      <td class="py-3 text-center font-bold text-slate-900">${p.qty} pcs</td>
      <td class="py-3 text-right font-extrabold text-orange-600">${formatCurrency(p.revenue, symbol)}</td>
    </tr>
  `).join('');

  const cashVal = (paymentBreakdown.find(p => p.method === 'CASH') || {}).total || 0;
  const cardVal = (paymentBreakdown.find(p => p.method === 'CARD') || {}).total || 0;
  const qrVal = (paymentBreakdown.find(p => p.method === 'QR_PAY') || {}).total || 0;

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Sales Analytics</h1>
          <p class="text-slate-400 text-sm mt-0.5">Real-time revenue metrics</p>
        </div>
        ${BoliButton({ id: 'export-reports-btn', label: 'Export', variant: 'secondary', icon: '📊' })}
      </div>

      ${BoliStatGroup({
        stats: [
          { label: 'Total Revenue', value: formatCurrency(summary.totalRevenue, symbol), subtext: "Today's Sales", icon: '💰', trendColor: 'text-emerald-600' },
          { label: 'Completed Orders', value: summary.orderCount, subtext: 'Across all channels', icon: '📦' },
          { label: 'Avg Ticket Size', value: avgTicket, subtext: 'Per customer order', icon: '🎫' },
          { label: 'Takeout Share', value: `${takeoutPercent}%`, subtext: 'Takeout vs Dine-in', icon: '🛍️', trendColor: 'text-orange-600' }
        ],
        className: 'mb-8'
      })}

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        ${BoliCard({
          className: 'p-6',
          content: `
            <h3 class="text-lg font-bold text-slate-900">🏆 Top Selling Menu Items</h3>
            <table class="w-full text-left">
              <thead>
                <tr class="text-slate-400 text-xs uppercase border-b border-slate-100 pb-2">
                  <th class="py-2">Item</th>
                  <th class="py-2 text-center">Qty Sold</th>
                  <th class="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                ${topProductsRows || '<tr><td colspan="3" class="py-8 text-center text-slate-400">No items sold yet</td></tr>'}
              </tbody>
            </table>
          `
        })}

        ${BoliCard({
          className: 'p-6 flex flex-col justify-between',
          content: `
            <h3 class="text-lg font-bold text-slate-900 mb-1">💳 Payment Breakdown</h3>
            <div class="space-y-3">
              <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span class="font-bold text-slate-700">💵 Cash</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(cashVal, symbol)}</span>
              </div>
              <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span class="font-bold text-slate-700">💳 Card</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(cardVal, symbol)}</span>
              </div>
              <div class="flex items-center justify-between py-2 text-sm">
                <span class="font-bold text-slate-700">📱 QR Pay</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(qrVal, symbol)}</span>
              </div>
            </div>
          `
        })}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${BoliCard({
          className: 'p-6 flex flex-col',
          content: `
            <h3 class="text-lg font-bold text-slate-900 mb-4">🛍️ Revenue by Order Mode</h3>
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="ordertype-chart" class="max-h-60"></canvas>
            </div>
          `
        })}

        ${BoliCard({
          className: 'p-6 flex flex-col',
          content: `
            <h3 class="text-lg font-bold text-slate-900 mb-4">💳 Payment Method Chart</h3>
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="payment-chart" class="max-h-60"></canvas>
            </div>
          `
        })}
      </div>
    </div>
  `;

  setTimeout(() => {
    if (!window.Chart) return;

    const takeoutRev = (revenueByType.find(r => r.orderType === 'TAKEOUT') || {}).revenue || 0;
    const dineInRev = (revenueByType.find(r => r.orderType === 'DINE_IN') || {}).revenue || 0;
    const deliveryRev = (revenueByType.find(r => r.orderType === 'DELIVERY') || {}).revenue || 0;

    const ctxType = document.getElementById('ordertype-chart')?.getContext('2d');
    if (ctxType) {
      new window.Chart(ctxType, {
        type: 'doughnut',
        data: {
          labels: ['Takeout / Pickup', 'Counter / Dine-In', 'Delivery'],
          datasets: [{
            data: [takeoutRev || 0, dineInRev || 0, deliveryRev || 0],
            backgroundColor: ['#f97316', '#a855f7', '#3b82f6']
          }]
        },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
      });
    }

    const ctxPay = document.getElementById('payment-chart')?.getContext('2d');
    if (ctxPay) {
      new window.Chart(ctxPay, {
        type: 'doughnut',
        data: {
          labels: ['Cash', 'Card', 'QR Pay'],
          datasets: [{
            data: [cashVal || 0, cardVal || 0, qrVal || 0],
            backgroundColor: ['#10b981', '#6366f1', '#ec4899']
          }]
        },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
      });
    }

    document.getElementById('export-reports-btn')?.addEventListener('click', () => {
      openExportReportsModal(data);
    });
  }, 100);
}
