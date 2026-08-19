// BoliFlow POS — Reports Analytics (Migrated)
// Uses BoliDesign System components. Chart.js for visualizations.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { BoliStatCard, BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { BoliButton } from '../../src/ui/button.js';

export function renderReportsComponent(container) {
  const summary = store.getDailySalesSummary();
  const orders = store.orders;
  const symbol = store.settings.currencySymbol || '$';

  // Calculate top products
  const productSalesMap = {};
  const modifierSalesMap = {};
  const orderTypeMap = { TAKEOUT: 0, DINE_IN: 0, DELIVERY: 0 };

  orders.forEach(o => {
    const type = o.orderType || 'TAKEOUT';
    orderTypeMap[type] = (orderTypeMap[type] || 0) + (o.total || 0);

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

  const topProductsRows = topProducts.map((p, idx) => `
    <tr class="border-b border-slate-100 text-sm">
      <td class="py-3 font-bold text-slate-700">#${idx + 1} ${p.name}</td>
      <td class="py-3 text-center font-bold text-slate-900">${p.qty} pcs</td>
      <td class="py-3 text-right font-extrabold text-orange-600">${formatCurrency(p.revenue, symbol)}</td>
    </tr>
  `).join('');

  const topModifiers = Object.values(modifierSalesMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const topModifiersRows = topModifiers.map((m, idx) => `
    <div class="flex items-center justify-between py-2 border-b border-slate-50 text-xs">
      <span class="font-bold text-slate-700">⚡ ${m.name}</span>
      <span class="text-slate-500 font-semibold">${m.count} picks (${formatCurrency(m.revenue, symbol)})</span>
    </div>
  `).join('');

  const takeoutPercent = Math.round(((orderTypeMap.TAKEOUT || 0) / (summary.totalRevenue || 1)) * 100);
  const avgTicket = summary.orderCount > 0 ? formatCurrency(summary.totalRevenue / summary.orderCount, symbol) : formatCurrency(0, symbol);

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Cafe & Takeout Sales Analytics</h1>
          <p class="text-slate-400 text-sm mt-0.5">Real-time revenue metrics, peak rush hours, and modifier popularity</p>
        </div>
        ${BoliButton({ id: 'export-reports-btn', label: 'Export', variant: 'secondary', icon: '📊' })}
      </div>

      <!-- METRIC CARDS -->
      ${BoliStatGroup({
        stats: [
          { label: 'Total Revenue', value: formatCurrency(summary.totalRevenue, symbol), subtext: "↑ Today's Sales", icon: '💰', trendColor: 'text-emerald-600' },
          { label: 'Completed Orders', value: summary.orderCount, subtext: 'Across all channels', icon: '📦' },
          { label: 'Avg Ticket Size', value: avgTicket, subtext: 'Per customer order', icon: '🎫' },
          { label: 'Takeout Share', value: `${takeoutPercent}%`, subtext: 'Takeout vs Dine-in', icon: '🛍️', trendColor: 'text-orange-600' }
        ],
        className: 'mb-8'
      })}

      <!-- CHARTS & TABLES GRID -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <!-- TOP SELLING PRODUCTS -->
        ${BoliCard({
          className: 'p-6',
          header: '<h3 class="text-lg font-bold text-slate-900">🏆 Top Selling Menu Items</h3>',
          body: `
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

        <!-- TOP MODIFIERS & ADD-ONS -->
        ${BoliCard({
          className: 'p-6 flex flex-col justify-between',
          header: `
            <h3 class="text-lg font-bold text-slate-900 mb-1">🥛 Top Milk & Syrup Add-Ons</h3>
            <p class="text-xs text-slate-400 mb-4">Most customized espresso & pastry add-ons</p>
          `,
          body: `
            <div class="space-y-2">
              ${topModifiersRows || '<div class="py-8 text-center text-slate-400 text-xs">No modifiers selected yet</div>'}
            </div>
            <div class="mt-6 p-4 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-between">
              <span class="text-xs font-bold text-amber-800">✨ Pro Tip</span>
              <span class="text-[11px] text-amber-700">Oat milk add-ons yield 22% higher profit margin per beverage!</span>
            </div>
          `
        })}
      </div>

      <!-- RUSH HOURS & ORDER TYPES CHARTS -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${BoliCard({
          className: 'p-6 flex flex-col',
          header: '<h3 class="text-lg font-bold text-slate-900 mb-4">🛍️ Revenue by Order Mode</h3>',
          body: `
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="ordertype-chart" class="max-h-60"></canvas>
            </div>
          `
        })}

        ${BoliCard({
          className: 'p-6 flex flex-col',
          header: '<h3 class="text-lg font-bold text-slate-900 mb-4">💳 Payment Method Breakdown</h3>',
          body: `
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="payment-chart" class="max-h-60"></canvas>
            </div>
          `
        })}
      </div>
    </div>
  `;

  // Render Charts if Chart.js is loaded
  setTimeout(() => {
    if (!window.Chart) return;

    const ctxType = document.getElementById('ordertype-chart')?.getContext('2d');
    if (ctxType) {
      new window.Chart(ctxType, {
        type: 'doughnut',
        data: {
          labels: ['Takeout / Pickup', 'Counter / Dine-In', 'Delivery Express'],
          datasets: [{
            data: [orderTypeMap.TAKEOUT || 10, orderTypeMap.DINE_IN || 5, orderTypeMap.DELIVERY || 2],
            backgroundColor: ['#f97316', '#a855f7', '#3b82f6']
          }]
        },
        options: {
          responsive: true,
          plugins: { legend: { position: 'bottom' } }
        }
      });
    }

    const ctxPay = document.getElementById('payment-chart')?.getContext('2d');
    if (ctxPay) {
      new window.Chart(ctxPay, {
        type: 'doughnut',
        data: {
          labels: ['Cash', 'Card', 'QR Pay'],
          datasets: [{
            data: [summary.cashSales || 1, summary.cardSales || 1, summary.qrSales || 1],
            backgroundColor: ['#10b981', '#6366f1', '#ec4899']
          }]
        },
        options: {
          responsive: true,
          plugins: { legend: { position: 'bottom' } }
        }
      });
    }

    // Export button
    document.getElementById('export-reports-btn')?.addEventListener('click', () => {
      const exportData = {
        date: new Date().toISOString(),
        summary,
        topProducts,
        topModifiers,
        orderTypeBreakdown: orderTypeMap
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BoliFlow_Report_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });
  }, 100);
}
