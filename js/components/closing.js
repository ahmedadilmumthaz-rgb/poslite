// BoliFlow POS — Daily Closing / Z-Report (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency, formatDate, generateZReportId } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliStatCard, BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliInput } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';

export function openDailyClosingModal() {
  const summary = store.getDailySalesSummary();
  const symbol = store.settings.currencySymbol || '$';

  let actualCashCount = summary.cashSales;

  const renderContent = () => {
    const variance = Math.round((actualCashCount - summary.cashSales) * 100) / 100;
    const isMatched = Math.abs(variance) < 0.01;

    return `
      ${BoliStatGroup({
        stats: [
          { label: 'Total Sales', value: formatCurrency(summary.totalRevenue, symbol), subtext: `${summary.orderCount} order(s)`, icon: '💰' },
          { label: 'Total Tax', value: formatCurrency(summary.totalTax, symbol), subtext: 'GST / Tax', icon: '📋' },
          { label: 'Discounts', value: `-${formatCurrency(summary.totalDiscount, symbol)}`, subtext: 'Promotions', icon: '🏷️', trendColor: 'text-red-500' }
        ],
        className: 'mb-5'
      })}

      ${BoliCard({
        className: 'p-4 space-y-2 mb-5',
        header: '<div class="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-2 border-b pb-1">Payment Method Breakdown</div>',
        body: `
          <div class="flex justify-between text-xs text-slate-600">
            <span>💵 Expected Cash Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.cashSales, symbol)}</span>
          </div>
          <div class="flex justify-between text-xs text-slate-600">
            <span>💳 Card Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.cardSales, symbol)}</span>
          </div>
          <div class="flex justify-between text-xs text-slate-600">
            <span>📱 QR Pay / Bank Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.qrSales, symbol)}</span>
          </div>
        `
      })}

      <!-- Physical Drawer Count Input -->
      ${BoliCard({
        className: 'p-5 bg-orange-50/50 border-orange-100 space-y-3',
        body: `
          <label class="block text-xs font-extrabold text-orange-900 uppercase tracking-wider">
            Counted Cash in Drawer
          </label>
          <div class="flex items-center gap-2">
            <span class="text-xl font-extrabold text-slate-500 pl-2">${symbol}</span>
            ${BoliInput({ id: 'drawer-cash-input', label: '', value: actualCashCount, className: 'flex-1 text-lg font-extrabold', type: 'number' })}
          </div>
          <div class="flex items-center justify-between text-xs font-bold pt-2">
            <span>Variance (Over / Short):</span>
            <span class="${isMatched ? 'text-emerald-600' : variance > 0 ? 'text-blue-600' : 'text-red-500'} text-sm font-extrabold">
              ${isMatched ? '✓ Exact Match' : `${variance > 0 ? '+' : ''}${formatCurrency(variance, symbol)}`}
            </span>
          </div>
        `
      })}

      ${BoliInput({ id: 'closing-notes-input', label: 'Closing Notes', placeholder: 'e.g. End of day shift closing notes...', className: 'mt-4' })}
    `;
  };

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-closing-btn', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'confirm-closing-btn', label: 'Close Register & Print Z-Report', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'closing-modal',
    title: 'Daily Register Closing (Z-Report)',
    content: renderContent(),
    footer,
    size: 'lg'
  });

  const attachListeners = () => {
    document.getElementById('cancel-closing-btn')?.addEventListener('click', closeBoliModal);

    const cashInput = document.getElementById('drawer-cash-input');
    if (cashInput) {
      cashInput.addEventListener('input', (e) => {
        actualCashCount = parseFloat(e.target.value) || 0;
        // Re-render the content area
        const modalBody = document.querySelector('#closing-modal .modal-body');
        if (modalBody) {
          modalBody.innerHTML = renderContent();
          attachListeners();
        }
      });
    }

    document.getElementById('confirm-closing-btn')?.addEventListener('click', () => {
      const closingNotes = document.getElementById('closing-notes-input')?.value || 'Shift Closed';
      const reportId = generateZReportId();

      const closingRecord = {
        reportId,
        timestamp: new Date().toISOString(),
        counterName: store.settings.counterName,
        totalRevenue: summary.totalRevenue,
        orderCount: summary.orderCount,
        cashExpected: summary.cashSales,
        cashCounted: actualCashCount,
        variance: Math.round((actualCashCount - summary.cashSales) * 100) / 100,
        notes: closingNotes
      };

      store.recordDailyClosing(closingRecord);
      bus.emit(EVENTS.SHIFT_ENDED, closingRecord);
      closeBoliModal();

      // Print Z-Report Slip
      printZReport(closingRecord, summary);
    });
  };

  setTimeout(attachListeners, 0);
}

function printZReport(closingRecord, summary) {
  const settings = store.settings;
  const symbol = settings.currencySymbol || '$';

  const zReportHtml = `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-4 border-b border-dashed border-slate-300">
        <div class="text-xl font-extrabold uppercase text-slate-900">${settings.shopName}</div>
        <div class="text-xs font-bold text-slate-700 mt-1 uppercase">Z-REPORT (DAILY CLOSING)</div>
        <div class="text-[11px] text-slate-500">${formatDate(closingRecord.timestamp, true)}</div>
      </div>

      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1">
        <div class="flex justify-between"><span>Report ID:</span><span class="font-bold">${closingRecord.reportId}</span></div>
        <div class="flex justify-between"><span>Counter:</span><span>${closingRecord.counterName}</span></div>
        <div class="flex justify-between"><span>Total Orders:</span><span class="font-bold">${closingRecord.orderCount}</span></div>
      </div>

      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1.5">
        <div class="flex justify-between"><span>Gross Sales:</span><span>${formatCurrency(summary.totalGross, symbol)}</span></div>
        <div class="flex justify-between"><span>Discounts:</span><span class="text-red-500">-${formatCurrency(summary.totalDiscount, symbol)}</span></div>
        <div class="flex justify-between font-bold"><span>Net Sales:</span><span>${formatCurrency(summary.netSales, symbol)}</span></div>
        <div class="flex justify-between"><span>Tax Collected:</span><span>${formatCurrency(summary.totalTax, symbol)}</span></div>
        <div class="flex justify-between text-sm font-extrabold border-t pt-1"><span>TOTAL REVENUE:</span><span>${formatCurrency(summary.totalRevenue, symbol)}</span></div>
      </div>

      <div class="py-3 text-xs space-y-1">
        <div class="flex justify-between"><span>Expected Cash:</span><span>${formatCurrency(summary.cashSales, symbol)}</span></div>
        <div class="flex justify-between"><span>Counted Cash:</span><span>${formatCurrency(closingRecord.cashCounted, symbol)}</span></div>
        <div class="flex justify-between font-bold"><span>Variance:</span><span>${formatCurrency(closingRecord.variance, symbol)}</span></div>
      </div>

      <div class="pt-4 text-center text-xs text-slate-400 border-t border-dashed border-slate-300">
        REGISTER CLOSED OFFICIALLY
      </div>
    </div>
  `;

  const content = `
    <div class="py-4 overflow-y-auto max-h-[70vh]">
      ${zReportHtml}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'done-zreport-btn', label: 'Done', variant: 'secondary' })}
      ${BoliButton({ id: 'print-zreport-btn', label: 'Print Z-Report', variant: 'primary', icon: '🖨️', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'zreport-modal',
    title: 'Z-Report Generated',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('close-zreport-btn')?.addEventListener('click', closeBoliModal);
    document.getElementById('done-zreport-btn')?.addEventListener('click', closeBoliModal);
    document.getElementById('print-zreport-btn')?.addEventListener('click', () => { window.print(); });
  }, 0);
}
