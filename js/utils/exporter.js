// BoliFlow POS — Report Exporter (PDF, Excel, JSON)
// Handles professional PDF report generation and multi-section Excel CSV downloads.

import { formatCurrency, formatDate } from './formatters.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { store } from '../store.js';

/**
 * Opens an interactive modal allowing the user to select PDF, Excel, or JSON export.
 * @param {Object} reportData
 */
export function openExportReportsModal(reportData) {
  const symbol = reportData.symbol || store.settings.currencySymbol || '$';
  const shopName = store.settings.shopName || 'BoliFlow Cafe & Takeout';
  const dateStr = new Date().toISOString().slice(0, 10);

  const content = `
    <div class="space-y-4">
      <p class="text-sm text-slate-500">Choose your preferred export format for the current sales analytics report:</p>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <!-- PDF Export Card -->
        <button id="export-as-pdf-btn" class="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-slate-200 hover:border-orange-500 hover:bg-orange-50/40 transition group text-center cursor-pointer">
          <div class="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-2xl mb-3 group-hover:scale-110 transition">
            📄
          </div>
          <div class="font-extrabold text-slate-900 text-sm">PDF Document</div>
          <div class="text-[11px] text-slate-400 font-medium mt-1">Printable formal report</div>
        </button>

        <!-- Excel Export Card -->
        <button id="export-as-excel-btn" class="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 transition group text-center cursor-pointer">
          <div class="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-2xl mb-3 group-hover:scale-110 transition">
            📊
          </div>
          <div class="font-extrabold text-slate-900 text-sm">Excel (.csv)</div>
          <div class="text-[11px] text-slate-400 font-medium mt-1">Formatted spreadsheet</div>
        </button>

        <!-- JSON Export Card -->
        <button id="export-as-json-btn" class="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 transition group text-center cursor-pointer">
          <div class="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center text-2xl mb-3 group-hover:scale-110 transition">
            🗃️
          </div>
          <div class="font-extrabold text-slate-900 text-sm">JSON Data</div>
          <div class="text-[11px] text-slate-400 font-medium mt-1">Raw structured backup</div>
        </button>
      </div>

      <div class="pt-3 border-t border-slate-100 flex justify-end">
        <button id="cancel-export-btn" class="h-10 px-4 rounded-xl text-slate-600 hover:bg-slate-100 font-bold text-xs transition">
          Close
        </button>
      </div>
    </div>
  `;

  openBoliModal({
    id: 'export-options-modal',
    title: 'Export Sales Report',
    content,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-export-btn')?.addEventListener('click', closeBoliModal);

    // PDF Export
    document.getElementById('export-as-pdf-btn')?.addEventListener('click', () => {
      closeBoliModal();
      exportReportToPDF(reportData);
    });

    // Excel Export
    document.getElementById('export-as-excel-btn')?.addEventListener('click', () => {
      closeBoliModal();
      exportReportToExcel(reportData);
    });

    // JSON Export
    document.getElementById('export-as-json-btn')?.addEventListener('click', () => {
      closeBoliModal();
      exportReportToJSON(reportData);
    });
  }, 0);
}

/**
 * Generates an Excel-compatible CSV with UTF-8 BOM and structured sections.
 * @param {Object} reportData
 */
export function exportReportToExcel(reportData) {
  const { symbol, summary = {}, sales = {}, profit = {}, expenses = {}, topProducts = [], revenueByType = [], paymentBreakdown = [], period = {} } = reportData;
  const shopName = store.settings.shopName || 'BoliFlow Cafe & Takeout';
  const taxLabel = store.settings.taxLabel || 'Tax';

  const grossSales = Number(sales.grossSales || summary.grossSales || summary.totalRevenue || 0);
  const totalDiscount = Number(sales.totalDiscount || summary.totalDiscount || 0);
  const netSales = Number(sales.netSales || summary.netSales || summary.totalRevenue || 0);
  const taxCollected = Number(sales.taxCollected || summary.taxCollected || 0);
  const serviceCharge = Number(sales.serviceChargeCollected || summary.serviceChargeCollected || 0);
  const totalExpenses = Number(expenses.totalExpenses || 0);
  const netProfit = Number(profit.netProfit !== undefined ? profit.netProfit : (netSales + serviceCharge - totalExpenses));
  const profitMargin = profit.profitMargin !== undefined ? profit.profitMargin : (netSales > 0 ? ((netProfit / netSales) * 100).toFixed(1) : '0.0');

  let csvContent = '\uFEFF'; // UTF-8 BOM for Excel compatibility

  // Title & Metadata
  csvContent += `"${shopName} - Financial & Sales Analytics Report"\n`;
  csvContent += `"Period","${period.label || 'All Time'}"\n`;
  csvContent += `"Generated On","${new Date().toLocaleString()}"\n`;
  csvContent += `"Currency","${symbol}"\n\n`;

  // SECTION 1: FINANCIAL & P&L STATEMENT
  csvContent += `"--- FINANCIAL & P&L STATEMENT ---"\n`;
  csvContent += `"Line Item","Amount (${symbol})"\n`;
  csvContent += `"Gross Sales","${grossSales.toFixed(2)}"\n`;
  csvContent += `"Discounts Given","-${totalDiscount.toFixed(2)}"\n`;
  csvContent += `"Net Sales","${netSales.toFixed(2)}"\n`;
  csvContent += `"Service Charge Collected","+${serviceCharge.toFixed(2)}"\n`;
  csvContent += `"Total Operating Revenue","${(netSales + serviceCharge).toFixed(2)}"\n`;
  csvContent += `"Total Operating Expenses","-${totalExpenses.toFixed(2)}"\n`;
  csvContent += `"NET PROFIT / LOSS","${netProfit.toFixed(2)}"\n`;
  csvContent += `"Profit Margin","${profitMargin}%"\n`;
  csvContent += `"${taxLabel} Collected (Fiduciary)","${taxCollected.toFixed(2)}"\n`;
  csvContent += `"Completed Orders","${sales.orderCount || summary.orderCount || 0}"\n`;
  csvContent += `"Average Order Value","${Number(sales.avgTicket || summary.avgTicket || 0).toFixed(2)}"\n\n`;

  // SECTION 2: OPERATING EXPENSES
  csvContent += `"--- OPERATING EXPENSES BREAKDOWN ---"\n`;
  csvContent += `"Category","Amount (${symbol})","Percentage"\n`;
  if (expenses.byCategory && expenses.byCategory.length > 0) {
    expenses.byCategory.forEach(c => {
      const pct = totalExpenses > 0 ? ((c.amount / totalExpenses) * 100).toFixed(1) : '0.0';
      csvContent += `"${c.category}","${Number(c.amount).toFixed(2)}","${pct}%"\n`;
    });
  } else {
    csvContent += `"None recorded","0.00","0.0%"\n`;
  }
  csvContent += '\n';

  // SECTION 3: TOP SELLING MENU ITEMS
  csvContent += `"--- TOP SELLING MENU ITEMS ---"\n`;
  csvContent += `"Rank","Product Name","Quantity Sold (pcs)","Revenue (${symbol})"\n`;
  if (topProducts && topProducts.length > 0) {
    topProducts.forEach((p, idx) => {
      csvContent += `"#${idx + 1}","${p.name.replace(/"/g, '""')}","${p.qty}","${Number(p.revenue).toFixed(2)}"\n`;
    });
  } else {
    csvContent += `"N/A","No items sold yet","0","0.00"\n`;
  }
  csvContent += '\n';

  // SECTION 4: REVENUE BY ORDER MODE
  csvContent += `"--- REVENUE BY ORDER MODE ---"\n`;
  csvContent += `"Order Mode","Revenue (${symbol})","Percentage"\n`;
  if (revenueByType && revenueByType.length > 0) {
    const tot = netSales > 0 ? netSales : 1;
    revenueByType.forEach(r => {
      const modeLabel = r.orderType === 'TAKEOUT' ? 'Takeout / Pickup' : r.orderType === 'DINE_IN' ? 'Counter / Dine-In' : 'Delivery';
      const pct = ((Number(r.revenue || 0) / tot) * 100).toFixed(1);
      csvContent += `"${modeLabel}","${Number(r.revenue || 0).toFixed(2)}","${pct}%"\n`;
    });
  }
  csvContent += '\n';

  // SECTION 5: PAYMENT BREAKDOWN
  csvContent += `"--- PAYMENT METHODS BREAKDOWN ---"\n`;
  csvContent += `"Payment Method","Total Amount (${symbol})","Percentage"\n`;
  if (paymentBreakdown && paymentBreakdown.length > 0) {
    const tot = (summary.totalRevenue || netSales) || 1;
    paymentBreakdown.forEach(p => {
      const pct = ((Number(p.total || 0) / tot) * 100).toFixed(1);
      csvContent += `"${p.method}","${Number(p.total || 0).toFixed(2)}","${pct}%"\n`;
    });
  }

  // Trigger Download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `BoliFlow_FinancialReport_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates and prints a clean, styled PDF document view.
 * @param {Object} reportData
 */
export function exportReportToPDF(reportData) {
  const { symbol, summary = {}, sales = {}, profit = {}, expenses = {}, topProducts = [], revenueByType = [], paymentBreakdown = [], period = {} } = reportData;
  const activeOutlet = (store.outlets || []).find(o => o.id === store.settings.activeOutletId);
  const logoUrl = activeOutlet?.logo || store.settings.shopLogo || '';
  const shopName = activeOutlet?.name || store.settings.shopName || 'BoliFlow Cafe & Takeout';
  const shopAddress = activeOutlet?.address || store.settings.shopAddress || '742 Evergreen Terrace, Downtown';
  const shopPhone = activeOutlet?.phone || store.settings.shopPhone || '+1 (555) 019-2834';
  const tinNumber = store.settings.tinNumber || '';
  const taxLabel = store.settings.taxLabel || 'Tax';
  const reportDate = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const grossSales = Number(sales.grossSales || summary.grossSales || summary.totalRevenue || 0);
  const totalDiscount = Number(sales.totalDiscount || summary.totalDiscount || 0);
  const netSales = Number(sales.netSales || summary.netSales || summary.totalRevenue || 0);
  const taxCollected = Number(sales.taxCollected || summary.taxCollected || 0);
  const serviceCharge = Number(sales.serviceChargeCollected || summary.serviceChargeCollected || 0);
  const totalExpenses = Number(expenses.totalExpenses || 0);
  const netProfit = Number(profit.netProfit !== undefined ? profit.netProfit : (netSales + serviceCharge - totalExpenses));
  const profitMargin = profit.profitMargin !== undefined ? profit.profitMargin : (netSales > 0 ? ((netProfit / netSales) * 100).toFixed(1) : '0.0');

  const topProductsHtml = (topProducts || []).map((p, idx) => `
    <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
      <td style="padding: 10px 8px; font-weight: 700; color: #1e293b;">#${idx + 1} ${p.name}</td>
      <td style="padding: 10px 8px; text-align: center; font-weight: 700; color: #334155;">${p.qty} pcs</td>
      <td style="padding: 10px 8px; text-align: right; font-weight: 800; color: #ea580c;">${formatCurrency(p.revenue, symbol)}</td>
    </tr>
  `).join('');

  const expensesHtml = (expenses.byCategory && expenses.byCategory.length > 0) ? expenses.byCategory.map(c => `
    <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
      <td style="padding: 8px; font-weight: 700; color: #1e293b;">${c.category}</td>
      <td style="padding: 8px; text-align: right; font-weight: 800; color: #dc2626;">-${formatCurrency(c.amount, symbol)}</td>
    </tr>
  `).join('') : `
    <tr><td colspan="2" style="text-align: center; padding: 12px; color: #94a3b8; font-size: 12px;">No expenses recorded</td></tr>
  `;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to export the PDF report.');
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Financial Report - ${shopName}</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 40px;
          background: #ffffff;
        }
        @media print {
          body { padding: 20px; }
          .no-print { display: none; }
        }
        .header {
          border-bottom: 2px solid #f1f5f9;
          padding-bottom: 20px;
          margin-bottom: 24px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
        }
        .brand-title {
          font-size: 24px;
          font-weight: 900;
          color: #0f172a;
          letter-spacing: -0.5px;
        }
        .brand-sub {
          font-size: 12px;
          color: #64748b;
          margin-top: 3px;
        }
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 12px;
          margin-bottom: 28px;
        }
        .stat-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          padding: 14px;
        }
        .stat-label {
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          color: #64748b;
          letter-spacing: 0.5px;
        }
        .stat-val {
          font-size: 18px;
          font-weight: 900;
          color: #0f172a;
          margin-top: 4px;
        }
        .section-title {
          font-size: 15px;
          font-weight: 800;
          color: #0f172a;
          margin-bottom: 10px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 24px;
        }
        th {
          background: #f1f5f9;
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          color: #475569;
          padding: 8px;
          text-align: left;
        }
        .pnl-table td {
          padding: 8px 12px;
          font-size: 13px;
          border-bottom: 1px solid #f1f5f9;
        }
        .footer {
          margin-top: 36px;
          border-top: 1px solid #e2e8f0;
          padding-top: 14px;
          display: flex;
          justify-content: space-between;
          font-size: 11px;
          color: #94a3b8;
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 20px; display: flex; justify-content: flex-end; gap: 10px;">
        <button onclick="window.print()" style="background: #ea580c; color: white; border: none; padding: 10px 20px; border-radius: 12px; font-weight: 700; cursor: pointer;">
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div class="header">
        <div style="display: flex; align-items: center; gap: 16px;">
          ${logoUrl ? `
            <img src="${logoUrl}" alt="${shopName}" style="max-height: 48px; max-width: 120px; object-fit: contain; border-radius: 8px;" />
          ` : ''}
          <div>
            <div class="brand-title">${shopName}</div>
            <div class="brand-sub">${shopAddress} • ${shopPhone}</div>
            ${tinNumber ? `<div class="brand-sub" style="font-weight: 800; color: #1e293b;">TIN: ${tinNumber}</div>` : ''}
            <div class="brand-sub" style="margin-top: 4px; font-weight: 700; color: #ea580c;">Financial & Sales Analytics Report • Period: ${period.label || 'All Time'}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 13px; font-weight: 800; color: #0f172a;">${reportDate}</div>
          <div class="brand-sub">Generated: ${new Date().toLocaleTimeString()}</div>
        </div>
      </div>

      <!-- KEY STATS -->
      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-label">Net Sales</div>
          <div class="stat-val">${formatCurrency(netSales, symbol)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">${taxLabel} Collected</div>
          <div class="stat-val">${formatCurrency(taxCollected, symbol)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Service Charge</div>
          <div class="stat-val">${formatCurrency(serviceCharge, symbol)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Total Expenses</div>
          <div class="stat-val" style="color: #dc2626;">-${formatCurrency(totalExpenses, symbol)}</div>
        </div>
        <div class="stat-box" style="border: 2px solid ${netProfit >= 0 ? '#10b981' : '#ef4444'}; background: ${netProfit >= 0 ? '#f0fdf4' : '#fef2f2'};">
          <div class="stat-label" style="color: ${netProfit >= 0 ? '#15803d' : '#b91c1c'};">Net Profit (${profitMargin}%)</div>
          <div class="stat-val" style="color: ${netProfit >= 0 ? '#15803d' : '#b91c1c'};">${formatCurrency(netProfit, symbol)}</div>
        </div>
      </div>

      <!-- P&L & EXPENSES SIDE BY SIDE -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
        <div>
          <div class="section-title">📊 Income & Expense Statement</div>
          <table class="pnl-table">
            <tbody>
              <tr><td>Gross Sales</td><td style="text-align: right; font-weight: 700;">${formatCurrency(grossSales, symbol)}</td></tr>
              <tr><td>Discounts Given</td><td style="text-align: right; font-weight: 700; color: #dc2626;">-${formatCurrency(totalDiscount, symbol)}</td></tr>
              <tr style="background: #f8fafc; font-weight: 800;"><td>Net Sales</td><td style="text-align: right;">${formatCurrency(netSales, symbol)}</td></tr>
              <tr><td>Service Charge Collected</td><td style="text-align: right; font-weight: 700;">+${formatCurrency(serviceCharge, symbol)}</td></tr>
              <tr style="background: #f1f5f9; font-weight: 900;"><td>Total Operating Revenue</td><td style="text-align: right;">${formatCurrency(netSales + serviceCharge, symbol)}</td></tr>
              <tr><td>Operating Expenses</td><td style="text-align: right; font-weight: 700; color: #dc2626;">-${formatCurrency(totalExpenses, symbol)}</td></tr>
              <tr style="background: ${netProfit >= 0 ? '#ecfdf5' : '#fef2f2'}; font-weight: 900; font-size: 14px; border-top: 2px solid #0f172a;">
                <td style="color: ${netProfit >= 0 ? '#059669' : '#dc2626'};">NET PROFIT / LOSS</td>
                <td style="text-align: right; color: ${netProfit >= 0 ? '#059669' : '#dc2626'};">${formatCurrency(netProfit, symbol)}</td>
              </tr>
              <tr style="font-size: 11px; color: #64748b; font-style: italic;">
                <td>${taxLabel} Collected (Fiduciary)</td>
                <td style="text-align: right;">${formatCurrency(taxCollected, symbol)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <div class="section-title">🧾 Operating Expenses Breakdown</div>
          <table>
            <thead>
              <tr><th>Category</th><th style="text-align: right;">Amount</th></tr>
            </thead>
            <tbody>
              ${expensesHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- TOP PRODUCTS -->
      <div class="section-title">🏆 Top Selling Menu Items</div>
      <table>
        <thead>
          <tr>
            <th>Item Name</th>
            <th style="text-align: center;">Qty Sold</th>
            <th style="text-align: right;">Total Revenue</th>
          </tr>
        </thead>
        <tbody>
          ${topProductsHtml || '<tr><td colspan="3" style="text-align: center; padding: 20px; color: #94a3b8;">No items sold</td></tr>'}
        </tbody>
      </table>

      <!-- PAYMENT BREAKDOWN & ORDER MODES -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
        <div>
          <div class="section-title">💳 Payment Breakdown</div>
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th style="text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(paymentBreakdown || []).map(p => `
                <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
                  <td style="padding: 8px; font-weight: 700;">${p.method}</td>
                  <td style="padding: 8px; text-align: right; font-weight: 800;">${formatCurrency(p.total, symbol)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div>
          <div class="section-title">🛍️ Revenue by Order Mode</div>
          <table>
            <thead>
              <tr>
                <th>Mode</th>
                <th style="text-align: right;">Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${(revenueByType || []).map(r => `
                <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
                  <td style="padding: 8px; font-weight: 700;">${r.orderType}</td>
                  <td style="padding: 8px; text-align: right; font-weight: 800;">${formatCurrency(r.revenue, symbol)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="footer">
        <div>Powered by BoliFlow SaaS POS • Financial Report</div>
        <div>Page 1 of 1</div>
      </div>

      <script>
        window.onload = function() {
          setTimeout(function() { window.print(); }, 500);
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Downloads raw JSON data for reporting/backup.
 * @param {Object} reportData
 */
export function exportReportToJSON(reportData) {
  const { summary, topProducts, paymentBreakdown } = reportData;
  const exportData = {
    generatedAt: new Date().toISOString(),
    shopName: store.settings.shopName || 'BoliFlow Cafe & Takeout',
    summary,
    topProducts,
    paymentBreakdown
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BoliFlow_Report_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
