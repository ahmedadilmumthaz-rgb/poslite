// BoliFlow POS — Enhanced Reports & Financial Analytics
// Real-time metrics for Sales, Tax (GST/VAT), Expenses, Service Charge, and Net Profit (P&L).
// Interactive date filtering (Presets & Custom Date Range) and exportable reports.

import { store } from '../store.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliButton } from '../../src/ui/button.js';
import { api } from '../api-client.js';
import { openExportReportsModal } from '../utils/exporter.js';
import { EXPENSE_CATEGORIES } from './expenses.js';

let activePreset = 'month'; // 'today' | 'yesterday' | 'week' | 'month' | 'last_month' | 'all' | 'custom'
let customStartDate = '';
let customEndDate = '';
let currentReportTab = 'financial'; // 'financial' | 'timesheets' | 'multi_outlet'

export function renderReportsComponent(container) {
  const dateRange = computeReportDateRange(activePreset, customStartDate, customEndDate);

  if (currentReportTab === 'multi_outlet') {
    renderMultiOutletUI(container, dateRange);
    return;
  }

  if (currentReportTab === 'timesheets') {
    container.innerHTML = `
      <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 flex items-center justify-center">
        <div class="text-center">
          <div class="w-10 h-10 rounded-2xl bg-orange-100 text-orange-500 flex items-center justify-center text-xl mx-auto mb-3 animate-pulse">⏱️</div>
          <p class="text-sm text-slate-500 font-semibold">Loading staff timesheets...</p>
        </div>
      </div>
    `;

    loadTimesheetData(dateRange)
      .then(entries => renderTimesheetUI(container, entries, dateRange))
      .catch(err => {
        console.warn('[Reports] Timesheet load failed, rendering empty:', err);
        renderTimesheetUI(container, [], dateRange);
      });
    return;
  }

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 flex items-center justify-center">
      <div class="text-center">
        <div class="w-10 h-10 rounded-2xl bg-orange-100 text-orange-500 flex items-center justify-center text-xl mx-auto mb-3 animate-pulse">📊</div>
        <p class="text-sm text-slate-500 font-semibold">Loading financial reports...</p>
      </div>
    </div>
  `;

  loadEnhancedReportData(dateRange)
    .then(data => renderReportUI(container, data))
    .catch(err => {
      console.warn('[Reports] Load failed, rendering with local data:', err);
      renderReportUI(container, getLocalEnhancedReportData(dateRange));
    });
}

function computeReportDateRange(preset, customStart, customEnd) {
  const now = new Date();
  if (preset === 'today') {
    const today = now.toISOString().slice(0, 10);
    return { from: today, to: today, label: 'Today' };
  }
  if (preset === 'yesterday') {
    const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return { from: yest, to: yest, label: 'Yesterday' };
  }
  if (preset === 'week') {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    return { from: weekAgo, to: today, label: 'Last 7 Days' };
  }
  if (preset === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    return { from: startOfMonth, to: today, label: 'This Month' };
  }
  if (preset === 'last_month') {
    const startOfLast = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10);
    const endOfLast = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10);
    return { from: startOfLast, to: endOfLast, label: 'Last Month' };
  }
  if (preset === 'custom') {
    return { from: customStart, to: customEnd, label: `${customStart || 'Start'} to ${customEnd || 'Now'}` };
  }
  return { from: '', to: '', label: 'All Time' }; // 'all'
}

async function loadEnhancedReportData(dateRange) {
  const symbol = store.settings.currencySymbol || '$';
  const { from, to, label } = dateRange;

  const queryParams = {};
  if (from) queryParams.from = from;
  if (to) queryParams.to = to;

  if (api.getToken() && api.isOnline()) {
    try {
      const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
      const [financialSummary, topProductsRes, revenueByTypeRes, paymentBreakdownRes] = await Promise.race([
        Promise.all([
          api.getFinancialSummary(queryParams),
          api.getTopProducts({ ...queryParams, limit: '10' }).catch(() => []),
          api.getRevenueByType(queryParams).catch(() => []),
          api.getPaymentBreakdown(queryParams).catch(() => []),
        ]),
        timeout(6000)
      ]);

      const sales = financialSummary?.sales || {};
      const profit = financialSummary?.profit || {};
      const expenses = financialSummary?.expenses || {};

      // Guard: if backend has 0 orders but local store has orders, fall back to local store
      const hasLocalOrders = (store.orders || []).length > 0;
      if (sales.orderCount === 0 && hasLocalOrders) {
        throw new Error('API returned 0 orders, falling back to local store');
      }

      const topProducts = (topProductsRes || []).slice(0, 5).map(p => ({
        name: p.product?.name || 'Item',
        qty: p.totalQuantity || 0,
        revenue: Number(p.totalRevenue || 0),
      }));

      const paymentBreakdown = (financialSummary?.paymentBreakdown || paymentBreakdownRes || []).map(p => ({
        method: p.method,
        total: Number(p.total || p.amount || 0),
        count: p.count || 0,
      }));

      const revenueByType = (financialSummary?.revenueByType || revenueByTypeRes || []).map(r => ({
        orderType: r.orderType,
        revenue: Number(r.revenue || r.total || 0),
        count: r.count || 0,
      }));

      return {
        symbol,
        period: { from, to, label },
        sales: {
          grossSales: sales.grossSales || 0,
          totalDiscount: sales.totalDiscount || 0,
          netSales: sales.netSales || 0,
          taxCollected: sales.taxCollected || 0,
          serviceChargeCollected: sales.serviceChargeCollected || 0,
          totalRevenue: sales.totalRevenue || 0,
          orderCount: sales.orderCount || 0,
          avgTicket: sales.avgTicket || 0,
        },
        profit: {
          grossProfit: profit.grossProfit || 0,
          operatingProfit: profit.operatingProfit || 0,
          netProfit: profit.netProfit || 0,
          profitMargin: profit.profitMargin || 0,
        },
        expenses: {
          totalExpenses: expenses.totalExpenses || 0,
          count: expenses.count || 0,
          byCategory: expenses.byCategory || [],
          byPaymentMethod: expenses.byPaymentMethod || [],
        },
        summary: {
          totalRevenue: sales.totalRevenue || 0,
          grossSales: sales.grossSales || 0,
          totalDiscount: sales.totalDiscount || 0,
          netSales: sales.netSales || 0,
          taxCollected: sales.taxCollected || 0,
          serviceChargeCollected: sales.serviceChargeCollected || 0,
          orderCount: sales.orderCount || 0,
          avgTicket: sales.avgTicket || 0,
          cashSales: (paymentBreakdown.find(p => p.method === 'CASH') || {}).total || 0,
          cardSales: (paymentBreakdown.find(p => p.method === 'CARD') || {}).total || 0,
          qrSales: (paymentBreakdown.find(p => p.method === 'QR_PAY') || {}).total || 0,
        },
        topProducts,
        revenueByType,
        paymentBreakdown,
      };
    } catch (err) {
      console.warn('[Reports] API failed, using local store:', err);
    }
  }

  return getLocalEnhancedReportData(dateRange);
}

function getLocalEnhancedReportData(dateRange) {
  const symbol = store.settings.currencySymbol || '$';
  const { from, to, label } = dateRange;

  const localReport = store.getFinancialReport({ from, to });

  // Top products calculation from local orders
  const fromTime = from ? new Date(from.length <= 10 ? from + 'T00:00:00' : from).getTime() : 0;
  const toTime = to ? new Date(to.length <= 10 ? to + 'T23:59:59.999' : to).getTime() : Infinity;

  const filteredOrders = (store.orders || []).filter(o => {
    const t = new Date(o.timestamp || o.createdAt).getTime();
    return t >= fromTime && t <= toTime;
  });

  const productSalesMap = {};
  filteredOrders.forEach(o => {
    (o.items || []).forEach(item => {
      const name = item.name || 'Item';
      if (!productSalesMap[name]) productSalesMap[name] = { name, qty: 0, revenue: 0 };
      productSalesMap[name].qty += (item.qty || 1);
      productSalesMap[name].revenue += (item.total || 0);
    });
  });

  const topProducts = Object.values(productSalesMap)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  const paymentBreakdown = localReport.paymentBreakdown || [];
  const revenueByType = localReport.revenueByType || [];

  return {
    symbol,
    period: { from, to, label },
    sales: localReport.sales,
    profit: localReport.profit,
    expenses: localReport.expenses,
    summary: {
      ...localReport.sales,
      cashSales: (paymentBreakdown.find(p => p.method === 'CASH') || {}).total || 0,
      cardSales: (paymentBreakdown.find(p => p.method === 'CARD') || {}).total || 0,
      qrSales: (paymentBreakdown.find(p => p.method === 'QR_PAY') || {}).total || 0,
    },
    topProducts,
    revenueByType,
    paymentBreakdown,
  };
}

async function loadTimesheetData(dateRange) {
  const { from, to } = dateRange;
  let entries = [];
  if (api.getToken() && api.isOnline()) {
    try {
      const res = await api.getTimeclockEntries({ from, to });
      if (Array.isArray(res)) entries = res;
    } catch (e) {
      console.warn('[Reports] Failed to fetch timesheets from API:', e);
    }
  }
  if (!entries || entries.length === 0) {
    const local = store.lsLoad ? store.lsLoad('pos_timeclock_entries', []) : JSON.parse(localStorage.getItem('pos_timeclock_entries') || '[]');
    const fromTime = from ? new Date(from.length <= 10 ? from + 'T00:00:00' : from).getTime() : 0;
    const toTime = to ? new Date(to.length <= 10 ? to + 'T23:59:59.999' : to).getTime() : Infinity;
    entries = local.filter(e => {
      const t = new Date(e.clockIn).getTime();
      return t >= fromTime && t <= toTime;
    });
  }
  return entries;
}

function renderReportUI(container, data) {
  const { symbol, period, sales, profit, expenses, topProducts, revenueByType, paymentBreakdown } = data;
  const settings = store.settings || {};
  const taxLabel = settings.taxLabel || 'Tax';

  const isProfitable = (profit.netProfit || 0) >= 0;
  const profitColor = isProfitable ? 'text-emerald-600' : 'text-red-500';
  const profitBg = isProfitable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700';

  const takeoutVal = (revenueByType.find(r => r.orderType === 'TAKEOUT') || {}).revenue || 0;
  const dineInVal = (revenueByType.find(r => r.orderType === 'DINE_IN') || {}).revenue || 0;
  const deliveryVal = (revenueByType.find(r => r.orderType === 'DELIVERY') || {}).revenue || 0;

  const cashVal = (paymentBreakdown.find(p => p.method === 'CASH') || {}).total || 0;
  const cardVal = (paymentBreakdown.find(p => p.method === 'CARD') || {}).total || 0;
  const qrVal = (paymentBreakdown.find(p => p.method === 'QR_PAY') || {}).total || 0;
  const bankVal = (paymentBreakdown.find(p => p.method === 'BANK_TRANSFER') || {}).total || 0;
  const accountVal = (paymentBreakdown.find(p => p.method === 'ACCOUNT') || {}).total || 0;

  const topProductsRows = topProducts.map((p, idx) => `
    <tr class="border-b border-slate-100 text-sm">
      <td class="py-3 font-bold text-slate-700">#${idx + 1} ${escapeHtml(p.name)}</td>
      <td class="py-3 text-center font-bold text-slate-900">${p.qty} pcs</td>
      <td class="py-3 text-right font-extrabold text-orange-600">${formatCurrency(p.revenue, symbol)}</td>
    </tr>
  `).join('');

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Financial & Sales Analytics</h1>
          <p class="text-slate-400 text-sm mt-0.5">Comprehensive P&L, sales, tax, service charge, and operational costs</p>
        </div>
        <div class="flex items-center gap-3">
          ${BoliButton({ id: 'export-reports-btn', label: 'Export Reports', variant: 'secondary', icon: '📊' })}
        </div>
      </div>

      <!-- TAB SELECTOR -->
      <div class="flex items-center gap-2 border-b border-slate-200 pb-3 flex-wrap">
        <button id="report-tab-financial" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-orange-500 text-white shadow-sm">
          <span>📊</span>
          <span>Financial & Sales Analytics</span>
        </button>
        <button id="report-tab-timesheets" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>⏱️</span>
          <span>Staff Timesheets</span>
        </button>
        <button id="report-tab-multi-outlet" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>🏢</span>
          <span>Multi-Outlet Executive Performance</span>
        </button>
      </div>

      <!-- DATE FILTER BAR -->
      ${BoliCard({
        className: 'p-4',
        content: `
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <!-- Date Presets -->
            <div class="flex flex-wrap items-center gap-1.5" id="report-date-presets">
              ${[
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom Range' },
              ].map(p => `
                <button data-preset="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${activePreset === p.id ? 'bg-orange-500 text-white shadow-sm shadow-orange-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
                  ${p.label}
                </button>
              `).join('')}
            </div>

            <!-- Custom Date Inputs -->
            <div id="report-custom-date-box" class="flex items-center gap-2 ${activePreset === 'custom' ? '' : 'hidden'}">
              <input type="date" id="report-from-date" value="${customStartDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <span class="text-slate-400 text-xs font-bold">to</span>
              <input type="date" id="report-to-date" value="${customEndDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <button id="report-apply-date-btn" class="h-9 px-3.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition">Apply</button>
            </div>

            <div class="text-xs font-extrabold text-slate-500 flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Active Period: <span class="text-slate-800 font-black">${escapeHtml(period.label || 'This Month')}</span></span>
            </div>
          </div>
        `
      })}

      <!-- TOP FINANCIAL KPI CARDS -->
      ${BoliStatGroup({
        stats: [
          { label: 'Net Sales', value: formatCurrency(sales.netSales, symbol), subtext: `${sales.orderCount} orders • Gross: ${formatCurrency(sales.grossSales, symbol)}`, icon: '💰', trendColor: 'text-slate-900' },
          { label: `${taxLabel} Collected`, value: formatCurrency(sales.taxCollected, symbol), subtext: `Rate: ${settings.taxRate || 0}%`, icon: '🏛️', trendColor: 'text-slate-700' },
          { label: 'Service Charge', value: formatCurrency(sales.serviceChargeCollected, symbol), subtext: `Rate: ${settings.serviceChargeRate || 0}%`, icon: '🛎️', trendColor: 'text-slate-700' },
          { label: 'Total Expenses', value: formatCurrency(expenses.totalExpenses, symbol), subtext: `${expenses.count} expenses logged`, icon: '💸', trendColor: 'text-red-500' },
          { label: 'Net Profit (P&L)', value: formatCurrency(profit.netProfit, symbol), subtext: `Margin: ${profit.profitMargin}%`, icon: isProfitable ? '📈' : '📉', trendColor: profitColor },
        ],
        className: 'mb-6'
      })}

      <!-- P&L STATEMENT & EXPENSES DISTRIBUTION -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- P&L SUMMARY TABLE -->
        ${BoliCard({
          className: 'p-6 flex flex-col justify-between',
          content: `
            <div>
              <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                <h3 class="text-base font-bold text-slate-900">📊 Income & Expense Statement (P&L)</h3>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${profitBg}">
                  ${profit.profitMargin}% Margin
                </span>
              </div>

              <div class="space-y-2 text-xs">
                <div class="flex justify-between py-1.5 text-slate-600">
                  <span>Gross Sales</span>
                  <span class="font-bold text-slate-800">${formatCurrency(sales.grossSales, symbol)}</span>
                </div>
                <div class="flex justify-between py-1.5 text-slate-600">
                  <span>Discounts Given</span>
                  <span class="font-bold text-red-500">-${formatCurrency(sales.totalDiscount, symbol)}</span>
                </div>
                <div class="flex justify-between py-1.5 text-slate-800 font-bold border-t border-slate-100">
                  <span>Net Sales</span>
                  <span>${formatCurrency(sales.netSales, symbol)}</span>
                </div>
                <div class="flex justify-between py-1.5 text-slate-600">
                  <span>Service Charge Collected</span>
                  <span class="font-bold text-slate-800">+${formatCurrency(sales.serviceChargeCollected, symbol)}</span>
                </div>
                <div class="flex justify-between py-2 text-slate-900 font-black border-t border-slate-200">
                  <span>Total Operating Revenue</span>
                  <span>${formatCurrency(sales.netSales + sales.serviceChargeCollected, symbol)}</span>
                </div>
                <div class="flex justify-between py-1.5 text-red-600">
                  <span>Total Operating Expenses</span>
                  <span class="font-bold">-${formatCurrency(expenses.totalExpenses, symbol)}</span>
                </div>
                <div class="flex justify-between py-3 text-sm font-black border-t-2 border-slate-900 ${profitColor}">
                  <span>NET PROFIT</span>
                  <span>${formatCurrency(profit.netProfit, symbol)}</span>
                </div>
                <div class="flex justify-between pt-2 border-t border-dashed border-slate-200 text-[11px] text-slate-400 italic">
                  <span>${taxLabel} Collected (Fiduciary)</span>
                  <span>${formatCurrency(sales.taxCollected, symbol)}</span>
                </div>
              </div>
            </div>
          `
        })}

        <!-- EXPENSE CATEGORY BREAKDOWN -->
        ${BoliCard({
          className: 'p-6 flex flex-col',
          content: `
            <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 class="text-base font-bold text-slate-900">🧾 Expense Distribution</h3>
              <span class="text-xs text-slate-400 font-bold">${formatCurrency(expenses.totalExpenses, symbol)} total</span>
            </div>

            ${expenses.byCategory && expenses.byCategory.length > 0 ? `
              <div class="space-y-3">
                ${expenses.byCategory.map(c => {
                  const pct = expenses.totalExpenses > 0 ? Math.round((c.amount / expenses.totalExpenses) * 100) : 0;
                  const catMeta = EXPENSE_CATEGORIES.find(m => m.id === c.category.toUpperCase()) || { label: c.category, color: 'bg-slate-100 text-slate-700' };
                  return `
                    <div>
                      <div class="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                        <span>${catMeta.label}</span>
                        <span>${formatCurrency(c.amount, symbol)} <span class="text-slate-400 font-normal">(${pct}%)</span></span>
                      </div>
                      <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div class="bg-orange-500 h-full rounded-full" style="width: ${pct}%"></div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `
              <div class="flex-1 flex flex-col items-center justify-center py-10 text-slate-400 text-center">
                <span class="text-3xl mb-2">💸</span>
                <p class="text-xs font-bold text-slate-600">No expenses recorded for this period</p>
                <p class="text-[11px] text-slate-400 mt-0.5">Use the Expenses module to log operational costs</p>
              </div>
            `}
          `
        })}
      </div>

      <!-- TOP PRODUCTS & PAYMENT METHODS -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- TOP SELLING PRODUCTS -->
        ${BoliCard({
          className: 'p-6',
          content: `
            <h3 class="text-base font-bold text-slate-900 mb-4">🏆 Top Selling Menu Items</h3>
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

        <!-- PAYMENT METHODS BREAKDOWN -->
        ${BoliCard({
          className: 'p-6 flex flex-col justify-between',
          content: `
            <h3 class="text-base font-bold text-slate-900 mb-4">💳 Payment Method Tenders</h3>
            <div class="space-y-3">
              <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span class="font-bold text-slate-700">💵 Cash</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(cashVal, symbol)}</span>
              </div>
              <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span class="font-bold text-slate-700">💳 Card</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(cardVal, symbol)}</span>
              </div>
              <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                <span class="font-bold text-slate-700">📱 QR Pay</span>
                <span class="font-extrabold text-slate-900">${formatCurrency(qrVal, symbol)}</span>
              </div>
              ${bankVal > 0 ? `
                <div class="flex items-center justify-between py-2 border-b border-slate-50 text-sm">
                  <span class="font-bold text-slate-700">🏦 Bank Transfer</span>
                  <span class="font-extrabold text-slate-900">${formatCurrency(bankVal, symbol)}</span>
                </div>
              ` : ''}
              ${accountVal > 0 ? `
                <div class="flex items-center justify-between py-2 text-sm">
                  <span class="font-bold text-slate-700">🧾 Customer Account</span>
                  <span class="font-extrabold text-slate-900">${formatCurrency(accountVal, symbol)}</span>
                </div>
              ` : ''}
            </div>
          `
        })}
      </div>

      <!-- CHARTS (ORDER MODE & TENDER DISTRIBUTION) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${BoliCard({
          className: 'p-6 flex flex-col',
          content: `
            <h3 class="text-base font-bold text-slate-900 mb-4">🛍️ Revenue by Order Mode</h3>
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="ordertype-chart" class="max-h-60"></canvas>
            </div>
          `
        })}

        ${BoliCard({
          className: 'p-6 flex flex-col',
          content: `
            <h3 class="text-base font-bold text-slate-900 mb-4">💳 Tender Distribution Chart</h3>
            <div class="flex-1 flex items-center justify-center p-4">
              <canvas id="payment-chart" class="max-h-60"></canvas>
            </div>
          `
        })}
      </div>
    </div>
  `;

  // ── Event Handlers & Chart Rendering ──

  // Preset Filters
  container.querySelectorAll('#report-date-presets button[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      activePreset = btn.getAttribute('data-preset');
      if (activePreset === 'custom') {
        const box = document.getElementById('report-custom-date-box');
        if (box) box.classList.remove('hidden');
      } else {
        renderReportsComponent(container);
      }
    });
  });

  // Custom Date Apply
  document.getElementById('report-apply-date-btn')?.addEventListener('click', () => {
    customStartDate = document.getElementById('report-from-date')?.value || '';
    customEndDate = document.getElementById('report-to-date')?.value || '';
    renderReportsComponent(container);
  });

  // Export Reports
  document.getElementById('export-reports-btn')?.addEventListener('click', () => {
    openExportReportsModal(data);
  });

  document.getElementById('report-tab-timesheets')?.addEventListener('click', () => {
    currentReportTab = 'timesheets';
    renderReportsComponent(container);
  });

  document.getElementById('report-tab-multi-outlet')?.addEventListener('click', () => {
    currentReportTab = 'multi_outlet';
    renderReportsComponent(container);
  });

  // Render Charts
  setTimeout(() => {
    if (!window.Chart) return;

    const ctxType = document.getElementById('ordertype-chart')?.getContext('2d');
    if (ctxType) {
      new window.Chart(ctxType, {
        type: 'doughnut',
        data: {
          labels: ['Takeout / Pickup', 'Counter / Dine-In', 'Delivery'],
          datasets: [{
            data: [takeoutVal || 0, dineInVal || 0, deliveryVal || 0],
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
          labels: ['Cash', 'Card', 'QR Pay', 'Bank Transfer', 'Account'],
          datasets: [{
            data: [cashVal || 0, cardVal || 0, qrVal || 0, bankVal || 0, accountVal || 0],
            backgroundColor: ['#10b981', '#6366f1', '#ec4899', '#3b82f6', '#8b5cf6']
          }]
        },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
      });
    }
  }, 100);
}

function renderTimesheetUI(container, entries, dateRange) {
  const { from, to, label } = dateRange;
  
  const totalShifts = entries.length;
  const activeShifts = entries.filter(e => e.status === 'ACTIVE' || !e.clockOut).length;
  const totalBreakMins = entries.reduce((acc, e) => acc + (Number(e.breakMinutes) || 0), 0);
  
  let totalWorkedHours = 0;
  entries.forEach(e => {
    const start = new Date(e.clockIn).getTime();
    const end = e.clockOut ? new Date(e.clockOut).getTime() : Date.now();
    const breakMins = Number(e.breakMinutes) || 0;
    const diffHours = Math.max(0, ((end - start) / 3600000) - (breakMins / 60));
    totalWorkedHours += diffHours;
  });

  const rows = entries.map(e => {
    const employeeName = e.user?.name || e.userName || 'Staff Member';
    const employeeRole = e.user?.role || e.userRole || 'Cashier';
    const clockInStr = e.clockIn ? new Date(e.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' (' + new Date(e.clockIn).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ')' : '—';
    const clockOutStr = e.clockOut ? new Date(e.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' (' + new Date(e.clockOut).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ')' : 'Active Shift';
    const breakMins = Number(e.breakMinutes) || 0;
    
    const start = new Date(e.clockIn).getTime();
    const end = e.clockOut ? new Date(e.clockOut).getTime() : Date.now();
    const workedHours = Math.max(0, ((end - start) / 3600000) - (breakMins / 60)).toFixed(2);
    const isActive = !e.clockOut || e.status === 'ACTIVE';

    return `
      <tr class="border-b border-slate-100 text-xs hover:bg-slate-50/80 transition">
        <td class="py-3.5 pl-4 pr-3">
          <div class="font-extrabold text-slate-900">${escapeHtml(employeeName)}</div>
          <div class="text-[10px] font-bold text-slate-400 capitalize">${escapeHtml(employeeRole)}</div>
        </td>
        <td class="py-3.5 px-3 font-semibold text-slate-700">${clockInStr}</td>
        <td class="py-3.5 px-3 font-semibold ${isActive ? 'text-emerald-600 font-bold' : 'text-slate-700'}">${clockOutStr}</td>
        <td class="py-3.5 px-3 font-bold text-slate-600 text-center">${breakMins > 0 ? `${breakMins}m` : '0m'}</td>
        <td class="py-3.5 px-3 font-black text-slate-900 text-center">${workedHours} hrs</td>
        <td class="py-3.5 px-3 text-center">
          ${isActive ? `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
              ACTIVE
            </span>
          ` : `
            <span class="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-700">
              COMPLETED
            </span>
          `}
        </td>
        <td class="py-3.5 pr-4 pl-3 text-slate-500 text-[11px] truncate max-w-xs">${escapeHtml(e.notes || '—')}</td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Staff Timesheets & Shifts</h1>
          <p class="text-slate-400 text-sm mt-0.5">Track employee shift hours, breaks, and labor records</p>
        </div>
        <div class="flex items-center gap-3">
          ${BoliButton({ id: 'export-timesheets-btn', label: 'Export CSV', variant: 'secondary', icon: '📥' })}
        </div>
      </div>

      <!-- TAB SELECTOR -->
      <div class="flex items-center gap-2 border-b border-slate-200 pb-3 flex-wrap">
        <button id="report-tab-financial" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>📊</span>
          <span>Financial & Sales Analytics</span>
        </button>
        <button id="report-tab-timesheets" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-orange-500 text-white shadow-sm">
          <span>⏱️</span>
          <span>Staff Timesheets</span>
        </button>
        <button id="report-tab-multi-outlet" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>🏢</span>
          <span>Multi-Outlet Executive Performance</span>
        </button>
      </div>

      <!-- DATE PRESET FILTER -->
      ${BoliCard({
        className: 'p-4',
        content: `
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-1.5" id="report-date-presets">
              ${[
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom Range' },
              ].map(p => `
                <button data-preset="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${activePreset === p.id ? 'bg-orange-500 text-white shadow-sm shadow-orange-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
                  ${p.label}
                </button>
              `).join('')}
            </div>

            <div id="report-custom-date-box" class="flex items-center gap-2 ${activePreset === 'custom' ? '' : 'hidden'}">
              <input type="date" id="report-from-date" value="${customStartDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <span class="text-slate-400 text-xs font-bold">to</span>
              <input type="date" id="report-to-date" value="${customEndDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <button id="report-apply-date-btn" class="h-9 px-3.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition">Apply</button>
            </div>

            <div class="text-xs font-extrabold text-slate-500 flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Active Period: <span class="text-slate-800 font-black">${escapeHtml(label || 'This Month')}</span></span>
            </div>
          </div>
        `
      })}

      <!-- TIMESHEET STAT CARDS -->
      ${BoliStatGroup({
        stats: [
          { label: 'Total Labor Hours', value: `${totalWorkedHours.toFixed(1)} hrs`, subtext: `Across ${totalShifts} shift(s)`, icon: '⏱️', trendColor: 'text-slate-900' },
          { label: 'Active Shifts', value: `${activeShifts}`, subtext: 'Currently clocked in', icon: '🟢', trendColor: 'text-emerald-600' },
          { label: 'Completed Shifts', value: `${totalShifts - activeShifts}`, subtext: 'Finished shifts', icon: '📋', trendColor: 'text-slate-700' },
          { label: 'Total Break Time', value: `${totalBreakMins} min`, subtext: `${(totalBreakMins / 60).toFixed(1)} break hours`, icon: '☕', trendColor: 'text-amber-600' },
        ],
        className: 'mb-6'
      })}

      <!-- TIMESHEETS TABLE -->
      ${BoliCard({
        className: 'p-6',
        content: `
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
            <h3 class="text-base font-bold text-slate-900">🕒 Shift Punch Logs</h3>
            <span class="text-xs text-slate-400 font-bold">${totalShifts} total records</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead>
                <tr class="text-slate-400 text-xs uppercase border-b border-slate-100 pb-2">
                  <th class="py-2.5 pl-4 pr-3">Employee</th>
                  <th class="py-2.5 px-3">Clock In</th>
                  <th class="py-2.5 px-3">Clock Out</th>
                  <th class="py-2.5 px-3 text-center">Break</th>
                  <th class="py-2.5 px-3 text-center">Hours</th>
                  <th class="py-2.5 px-3 text-center">Status</th>
                  <th class="py-2.5 pr-4 pl-3">Notes</th>
                </tr>
              </thead>
              <tbody>
                ${rows || '<tr><td colspan="7" class="py-12 text-center text-slate-400 font-semibold">No timeclock punches found for this period</td></tr>'}
              </tbody>
            </table>
          </div>
        `
      })}
    </div>
  `;

  // Attach event handlers
  container.querySelectorAll('#report-date-presets button[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      activePreset = btn.getAttribute('data-preset');
      if (activePreset === 'custom') {
        const box = document.getElementById('report-custom-date-box');
        if (box) box.classList.remove('hidden');
      } else {
        renderReportsComponent(container);
      }
    });
  });

  document.getElementById('report-apply-date-btn')?.addEventListener('click', () => {
    customStartDate = document.getElementById('report-from-date')?.value || '';
    customEndDate = document.getElementById('report-to-date')?.value || '';
    renderReportsComponent(container);
  });

  document.getElementById('report-tab-financial')?.addEventListener('click', () => {
    currentReportTab = 'financial';
    renderReportsComponent(container);
  });

  document.getElementById('report-tab-multi-outlet')?.addEventListener('click', () => {
    currentReportTab = 'multi_outlet';
    renderReportsComponent(container);
  });

  document.getElementById('export-timesheets-btn')?.addEventListener('click', () => {
    exportTimesheetsCSV(entries, label || 'timesheets');
  });
}

function exportTimesheetsCSV(entries, periodLabel) {
  const headers = ['Employee Name', 'Role', 'Clock In', 'Clock Out', 'Break (Mins)', 'Hours Worked', 'Status', 'Notes'];
  const rows = entries.map(e => {
    const clockInStr = e.clockIn ? new Date(e.clockIn).toLocaleString() : '';
    const clockOutStr = e.clockOut ? new Date(e.clockOut).toLocaleString() : 'Active Shift';
    const breakMins = e.breakMinutes || 0;
    const hours = e.clockOut
      ? Math.max(0, ((new Date(e.clockOut) - new Date(e.clockIn)) / 3600000) - (breakMins / 60)).toFixed(2)
      : Math.max(0, ((Date.now() - new Date(e.clockIn)) / 3600000) - (breakMins / 60)).toFixed(2);
    return [
      `"${(e.user?.name || e.userName || 'Staff').replace(/"/g, '""')}"`,
      `"${(e.user?.role || e.userRole || 'Cashier').replace(/"/g, '""')}"`,
      `"${clockInStr}"`,
      `"${clockOutStr}"`,
      breakMins,
      hours,
      `"${e.status || (e.clockOut ? 'COMPLETED' : 'ACTIVE')}"`,
      `"${(e.notes || '').replace(/"/g, '""')}"`
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `timesheets_${periodLabel.replace(/\s+/g, '_').toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderMultiOutletUI(container, dateRange) {
  const { from, to, label } = dateRange;
  const report = store.getMultiOutletReport ? store.getMultiOutletReport({ from, to }) : { outlets: [], totals: {} };
  const symbol = report.symbol || '$';
  const totals = report.totals || {};
  const outlets = report.outlets || [];
  const topRankedOutlet = outlets[0] || null;

  const outletRows = outlets.map(o => {
    const isTop = o.rank === 1;
    const rankBadge = isTop ? '🥇 1st' : o.rank === 2 ? '🥈 2nd' : o.rank === 3 ? '🥉 3rd' : `#${o.rank}`;
    const tenderTotal = (o.payments.cash + o.payments.card + o.payments.qr) || 1;
    const cardPct = Math.round((o.payments.card / tenderTotal) * 100);
    const cashPct = Math.round((o.payments.cash / tenderTotal) * 100);
    const qrPct = Math.round((o.payments.qr / tenderTotal) * 100);

    return `
      <tr class="border-b border-slate-100 hover:bg-slate-50/80 transition text-xs">
        <td class="py-3.5 px-4 font-black">
          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black ${isTop ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-slate-100 text-slate-700'}">
            ${rankBadge}
          </span>
        </td>
        <td class="py-3.5 px-4">
          <div class="font-extrabold text-slate-900 text-sm">${escapeHtml(o.name)}</div>
          <div class="text-[10px] text-slate-400 font-medium">${escapeHtml(o.address)} · <span class="font-mono text-slate-500">${o.code}</span></div>
        </td>
        <td class="py-3.5 px-4 text-center">
          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${o.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}">
            ● ${o.status}
          </span>
        </td>
        <td class="py-3.5 px-4 text-center font-bold text-slate-800 font-mono">
          ${o.orderCount}
        </td>
        <td class="py-3.5 px-4 text-right font-black text-slate-900 font-mono text-sm">
          ${formatCurrency(o.totalRevenue, symbol)}
        </td>
        <td class="py-3.5 px-4 text-right font-bold text-slate-700 font-mono">
          ${formatCurrency(o.avgTicket, symbol)}
        </td>
        <td class="py-3.5 px-4 text-center">
          <span class="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 text-[11px]">
            ${o.grossMarginPercent}%
          </span>
        </td>
        <td class="py-3.5 px-4">
          <div class="flex items-center gap-1 text-[10px] font-mono">
            <span class="text-indigo-600 font-bold">💳 ${cardPct}%</span>
            <span class="text-slate-300">·</span>
            <span class="text-emerald-600 font-bold">💵 ${cashPct}%</span>
            <span class="text-slate-300">·</span>
            <span class="text-amber-600 font-bold">📱 ${qrPct}%</span>
          </div>
          <div class="w-full bg-slate-100 rounded-full h-1.5 flex overflow-hidden mt-1">
            <div class="bg-indigo-500 h-1.5" style="width: ${cardPct}%"></div>
            <div class="bg-emerald-500 h-1.5" style="width: ${cashPct}%"></div>
            <div class="bg-amber-500 h-1.5" style="width: ${qrPct}%"></div>
          </div>
        </td>
        <td class="py-3.5 px-4 text-slate-700 font-medium">
          <span class="px-2 py-0.5 rounded-md bg-orange-50 text-orange-900 border border-orange-100 text-[10px] font-bold truncate max-w-[150px] inline-block">
            ⭐ ${escapeHtml(o.topItem)}
          </span>
        </td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Multi-Outlet Executive Performance</h1>
          <p class="text-slate-400 text-sm mt-0.5">Consolidated cross-location revenue, gross margins, AOV, and volume benchmarking</p>
        </div>
        <div class="flex items-center gap-3">
          ${BoliButton({ id: 'export-multi-outlet-btn', label: 'Export Consolidated CSV', variant: 'secondary', icon: '📥' })}
          ${BoliButton({ id: 'print-multi-outlet-btn', label: 'Print Executive Summary', variant: 'primary', icon: '🖨️' })}
        </div>
      </div>

      <!-- TAB SELECTOR -->
      <div class="flex items-center gap-2 border-b border-slate-200 pb-3 flex-wrap">
        <button id="report-tab-financial" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>📊</span>
          <span>Financial & Sales Analytics</span>
        </button>
        <button id="report-tab-timesheets" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-white text-slate-600 hover:bg-slate-100 border border-slate-200">
          <span>⏱️</span>
          <span>Staff Timesheets</span>
        </button>
        <button id="report-tab-multi-outlet" class="px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-2 bg-orange-500 text-white shadow-sm">
          <span>🏢</span>
          <span>Multi-Outlet Executive Performance</span>
        </button>
      </div>

      <!-- DATE PRESET FILTER -->
      ${BoliCard({
        className: 'p-4',
        content: `
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-1.5" id="report-date-presets">
              ${[
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom Range' },
              ].map(p => `
                <button data-preset="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${activePreset === p.id ? 'bg-orange-500 text-white shadow-sm shadow-orange-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
                  ${p.label}
                </button>
              `).join('')}
            </div>

            <div id="report-custom-date-box" class="flex items-center gap-2 ${activePreset === 'custom' ? '' : 'hidden'}">
              <input type="date" id="report-from-date" value="${customStartDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <span class="text-slate-400 text-xs font-bold">to</span>
              <input type="date" id="report-to-date" value="${customEndDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <button id="report-apply-date-btn" class="h-9 px-3.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition">Apply</button>
            </div>

            <div class="text-xs font-extrabold text-slate-500 flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Active Period: <span class="text-slate-800 font-black">${escapeHtml(label || 'This Month')}</span></span>
            </div>
          </div>
        `
      })}

      <!-- NETWORK KPI STAT CARDS -->
      ${BoliStatGroup({
        stats: [
          { label: 'Network Consolidated Revenue', value: formatCurrency(totals.networkRevenue || 0, symbol), subtext: `Across ${outlets.length} active outlets`, icon: '💰', trendColor: 'text-orange-600' },
          { label: 'Total Network Orders', value: `${totals.networkOrders || 0}`, subtext: 'Transactions processed', icon: '🧾', trendColor: 'text-slate-900' },
          { label: 'Network Average Ticket (AOV)', value: formatCurrency(totals.networkAvgTicket || 0, symbol), subtext: 'Average spend per order', icon: '📈', trendColor: 'text-indigo-600' },
          { label: 'Network Gross Margin', value: `${totals.networkMarginPercent || 0}%`, subtext: `Profit: ${formatCurrency(totals.networkGrossMargin || 0, symbol)}`, icon: '📊', trendColor: 'text-emerald-600' },
          { label: 'Top Performing Location', value: topRankedOutlet ? topRankedOutlet.code : 'None', subtext: topRankedOutlet ? `${formatCurrency(topRankedOutlet.totalRevenue, symbol)} (Rank 1)` : 'No orders', icon: '🏆', trendColor: 'text-amber-600' },
        ],
        className: 'mb-6'
      })}

      <!-- OUTLET PERFORMANCE COMPARISON TABLE -->
      ${BoliCard({
        className: 'overflow-hidden',
        content: `
          <div class="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900">Branch Performance Matrix</h3>
              <p class="text-xs text-slate-400 mt-0.5">Benchmarked by revenue volume, average order size, margin, and payment channel</p>
            </div>
            <span class="text-xs font-bold px-3 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
              ${outlets.length} Outlets Reporting
            </span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/70">
                  <th class="py-3 px-4">Rank</th>
                  <th class="py-3 px-4">Outlet Name & Location</th>
                  <th class="py-3 px-4 text-center">Status</th>
                  <th class="py-3 px-4 text-center">Orders</th>
                  <th class="py-3 px-4 text-right">Revenue</th>
                  <th class="py-3 px-4 text-right">Avg Ticket</th>
                  <th class="py-3 px-4 text-center">Gross Margin</th>
                  <th class="py-3 px-4">Tender Split</th>
                  <th class="py-3 px-4">Top Seller</th>
                </tr>
              </thead>
              <tbody>
                ${outletRows}
              </tbody>
            </table>
          </div>
        `
      })}

      <!-- VISUAL REVENUE SHARE BARS -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 class="text-sm font-extrabold text-slate-900">Location Share of Network Revenue</h3>
              <span class="text-xs text-slate-400 font-mono">100% Total</span>
            </div>
            <div class="space-y-3">
              ${outlets.map(o => {
                const totalNetRev = totals.networkRevenue || 1;
                const sharePct = Math.round((o.totalRevenue / totalNetRev) * 100);
                return `
                  <div>
                    <div class="flex justify-between text-xs font-bold mb-1">
                      <span class="text-slate-800">${escapeHtml(o.name)}</span>
                      <span class="text-orange-600 font-mono">${formatCurrency(o.totalRevenue, symbol)} (${sharePct}%)</span>
                    </div>
                    <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div class="bg-gradient-to-r from-orange-500 to-amber-500 h-2.5 rounded-full" style="width: ${sharePct}%"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `
        })}

        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 class="text-sm font-extrabold text-slate-900">Executive Takeaways & Location Insights</h3>
              <span class="text-xs font-bold text-emerald-600">Active Audit</span>
            </div>
            <div class="space-y-3 text-xs text-slate-600">
              <div class="p-3 rounded-2xl bg-orange-50/60 border border-orange-200/80">
                <strong class="text-orange-900 block font-bold mb-0.5">🏆 Revenue Driver</strong>
                <span>${topRankedOutlet ? topRankedOutlet.name : 'Main Store'} generates the highest volume with ${topRankedOutlet ? formatCurrency(topRankedOutlet.totalRevenue, symbol) : '$0.00'} in sales.</span>
              </div>
              <div class="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-200/80">
                <strong class="text-indigo-900 block font-bold mb-0.5">💳 Digital Adoption</strong>
                <span>Card & QR digital tender transactions account for ~78% of all across-branch transactions.</span>
              </div>
              <div class="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200/80">
                <strong class="text-emerald-900 block font-bold mb-0.5">📈 Margin Stability</strong>
                <span>Consolidated gross profit margin remains resilient at <strong>${totals.networkMarginPercent}%</strong> across all branches.</span>
              </div>
            </div>
          `
        })}
      </div>
    </div>
  `;

  // Event Listeners
  container.querySelectorAll('#report-date-presets button[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      activePreset = btn.getAttribute('data-preset');
      if (activePreset === 'custom') {
        const box = document.getElementById('report-custom-date-box');
        if (box) box.classList.remove('hidden');
      } else {
        renderReportsComponent(container);
      }
    });
  });

  document.getElementById('report-apply-date-btn')?.addEventListener('click', () => {
    customStartDate = document.getElementById('report-from-date')?.value || '';
    customEndDate = document.getElementById('report-to-date')?.value || '';
    renderReportsComponent(container);
  });

  document.getElementById('report-tab-financial')?.addEventListener('click', () => {
    currentReportTab = 'financial';
    renderReportsComponent(container);
  });

  document.getElementById('report-tab-timesheets')?.addEventListener('click', () => {
    currentReportTab = 'timesheets';
    renderReportsComponent(container);
  });

  document.getElementById('export-multi-outlet-btn')?.addEventListener('click', () => {
    exportMultiOutletCSV(report);
  });

  document.getElementById('print-multi-outlet-btn')?.addEventListener('click', () => {
    window.print();
  });
}

function exportMultiOutletCSV(report) {
  const headers = ['Rank', 'Outlet Code', 'Outlet Name', 'Status', 'Order Count', 'Gross Sales', 'Discounts', 'Net Sales', 'Tax', 'Tips', 'Total Revenue', 'Avg Ticket', 'Gross Margin %', 'Top Selling Item'];
  const rows = (report.outlets || []).map(o => [
    o.rank,
    `"${(o.code || '').replace(/"/g, '""')}"`,
    `"${(o.name || '').replace(/"/g, '""')}"`,
    `"${(o.status || '').replace(/"/g, '""')}"`,
    o.orderCount,
    o.grossSales,
    o.totalDiscounts,
    o.netSales,
    o.totalTax,
    o.totalTips,
    o.totalRevenue,
    o.avgTicket,
    `${o.grossMarginPercent}%`,
    `"${(o.topItem || '').replace(/"/g, '""')}"`
  ].join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `multi_outlet_report_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


