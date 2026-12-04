// BoliFlow POS — Daily Closing / Z-Report (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { api } from '../api-client.js';
import { formatCurrency, formatDate, generateZReportId } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliStatCard, BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliInput } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { getDenominations, getSecondaryDenominations, BoliCashCount, attachCashCount } from '../../src/modules/pos/cash-count.js';
import { shiftManager } from '../../src/modules/pos/opening-float.js';
import { toast } from '../toast.js';
import { thermalHardware } from '../utils/escpos.js';
import { openCardSettlementModal } from '../../src/modules/pos/card-settlement-modal.js';

export function openDailyClosingModal() {
  const summary = store.getDailySalesSummary();
  const symbol = store.settings.currencySymbol || '$';
  const secInfo = store.getSecondaryCurrencyInfo();
  const denominations = getDenominations(store.settings).filter(d => d.enabled !== false);
  const secondaryDenominations = getSecondaryDenominations(store.settings).filter(d => d.enabled !== false);

  let tipMode = 'equal'; // 'equal' | 'role_split' | 'hours_worked'
  let tipPaidOut = false;

  const currentShift = shiftManager.getCurrentShift();
  const openingFloat = Number(currentShift?.openingFloat || 0);
  const openingFloatSecondary = Number(currentShift?.openingFloatSecondary || 0);

  const expectedPrimaryCash = shiftManager.getExpectedDrawerCash(summary.primaryCashSales ?? summary.cashSales);
  const expectedSecondaryCash = shiftManager.getExpectedSecondaryDrawerCash(summary.secondaryCashSales || 0);

  let actualCashCount = expectedPrimaryCash;
  let actualSecondaryCashCount = expectedSecondaryCash;
  let cashCounts = [];
  let secondaryCashCounts = [];
  let closingNotes = '';

  const renderContent = () => {
    const payIns = shiftManager.getTotalPayIns('PRIMARY');
    const payOuts = shiftManager.getTotalPayOuts('PRIMARY');
    const drops = shiftManager.getTotalDrops('PRIMARY');
    const expectedDrawerCash = expectedPrimaryCash;

    const payInsSec = shiftManager.getTotalPayIns('SECONDARY');
    const payOutsSec = shiftManager.getTotalPayOuts('SECONDARY');
    const dropsSec = shiftManager.getTotalDrops('SECONDARY');
    const expectedDrawerCashSec = expectedSecondaryCash;

    const tipDist = store.getTipPoolDistribution ? store.getTipPoolDistribution({ mode: tipMode }) : null;

    const variance = Math.round((actualCashCount - expectedDrawerCash) * 100) / 100;
    const isMatched = Math.abs(variance) < 0.01;

    const varianceSec = Math.round((actualSecondaryCashCount - expectedDrawerCashSec) * 100) / 100;
    const isMatchedSec = Math.abs(varianceSec) < 0.01;

    return `
      ${BoliStatGroup({
        cols: '2',
        stats: [
          { label: 'Total Sales', value: formatCurrency(summary.totalRevenue, symbol), subtext: `${summary.orderCount} order(s)`, icon: '💰' },
          { label: 'Total Tax', value: formatCurrency(summary.totalTax, symbol), subtext: 'GST / Tax', icon: '📋' },
          ...(summary.totalServiceCharge > 0 ? [{ label: 'Service Charge', value: formatCurrency(summary.totalServiceCharge, symbol), subtext: 'Fees', icon: '🧾' }] : []),
          ...(summary.totalTips > 0 ? [{ label: 'Staff Tips', value: `+${formatCurrency(summary.totalTips, symbol)}`, subtext: `Cash: ${formatCurrency(summary.cashTips, symbol)} · Card: ${formatCurrency(summary.cardTips, symbol)}`, icon: '☕', trendColor: 'text-emerald-600' }] : []),
          { label: 'Discounts', value: `-${formatCurrency(summary.totalDiscount, symbol)}`, subtext: 'Promotions', icon: '🏷️', trendColor: 'text-red-500' }
        ],
        className: 'mb-5'
      })}

      <!-- DRAWER RECONCILIATION BRIDGE -->
      ${secInfo.enabled ? `
        ${BoliCard({
          className: 'p-4 space-y-3 mb-4 bg-slate-50/70 border-slate-200',
          content: `
            <div class="flex items-center justify-between border-b border-slate-200 pb-1">
              <div class="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">
                💵 Dual-Tray Drawer Reconciliation Bridge
              </div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800">
                ${symbol} & ${secInfo.code}
              </span>
            </div>

            <!-- Primary Drawer Reconciliation -->
            <div class="space-y-1.5 p-3 rounded-xl bg-white border border-slate-200/80">
              <div class="text-[11px] font-black uppercase text-slate-700 flex items-center justify-between border-b pb-1">
                <span>💵 Primary Drawer (${symbol})</span>
                <span class="text-orange-600 font-extrabold">Expected: ${formatCurrency(expectedDrawerCash, symbol)}</span>
              </div>
              <div class="flex justify-between text-xs text-slate-600">
                <span>Opening Cash Float:</span>
                <span class="font-bold text-slate-900">${formatCurrency(openingFloat, symbol)}</span>
              </div>
              <div class="flex justify-between text-xs text-slate-600">
                <span>(+) Cash Sales:</span>
                <span class="font-bold text-slate-900">+${formatCurrency(summary.primaryCashSales ?? summary.cashSales, symbol)}</span>
              </div>
              ${payIns > 0 ? `
                <div class="flex justify-between text-xs text-emerald-600">
                  <span>(+) Pay-Ins:</span>
                  <span class="font-bold">+${formatCurrency(payIns, symbol)}</span>
                </div>
              ` : ''}
              ${payOuts > 0 ? `
                <div class="flex justify-between text-xs text-red-500">
                  <span>(-) Pay-Outs:</span>
                  <span class="font-bold">-${formatCurrency(payOuts, symbol)}</span>
                </div>
              ` : ''}
              ${drops > 0 ? `
                <div class="flex justify-between text-xs text-blue-600">
                  <span>(-) Safe Drops:</span>
                  <span class="font-bold">-${formatCurrency(drops, symbol)}</span>
                </div>
              ` : ''}
            </div>

            <!-- Secondary Drawer Reconciliation -->
            <div class="space-y-1.5 p-3 rounded-xl bg-purple-50/50 border border-purple-200/80">
              <div class="text-[11px] font-black uppercase text-purple-900 flex items-center justify-between border-b border-purple-200/60 pb-1">
                <span>💶 Secondary Drawer (${secInfo.symbol} ${secInfo.code})</span>
                <span class="text-purple-800 font-extrabold">Expected: ${formatCurrency(expectedDrawerCashSec, secInfo.symbol)}</span>
              </div>
              <div class="flex justify-between text-xs text-purple-900/80">
                <span>Opening Cash Float:</span>
                <span class="font-bold text-purple-950">${formatCurrency(openingFloatSecondary, secInfo.symbol)}</span>
              </div>
              <div class="flex justify-between text-xs text-purple-900/80">
                <span>(+) Foreign Cash Tendered:</span>
                <span class="font-bold text-purple-950">+${formatCurrency(summary.secondaryCashSales || 0, secInfo.symbol)}</span>
              </div>
              ${payInsSec > 0 ? `
                <div class="flex justify-between text-xs text-emerald-700">
                  <span>(+) Pay-Ins:</span>
                  <span class="font-bold">+${formatCurrency(payInsSec, secInfo.symbol)}</span>
                </div>
              ` : ''}
              ${payOutsSec > 0 ? `
                <div class="flex justify-between text-xs text-red-600">
                  <span>(-) Pay-Outs:</span>
                  <span class="font-bold">-${formatCurrency(payOutsSec, secInfo.symbol)}</span>
                </div>
              ` : ''}
              ${dropsSec > 0 ? `
                <div class="flex justify-between text-xs text-blue-700">
                  <span>(-) Safe Drops:</span>
                  <span class="font-bold">-${formatCurrency(dropsSec, secInfo.symbol)}</span>
                </div>
              ` : ''}
            </div>
          `
        })}
      ` : `
        ${BoliCard({
          className: 'p-4 space-y-2 mb-4 bg-slate-50/70 border-slate-200',
          content: `
            <div class="font-extrabold text-slate-800 uppercase tracking-wider text-[11px] mb-2 border-b border-slate-200 pb-1">
              💵 Register Drawer Reconciliation Bridge
            </div>
            <div class="flex justify-between text-xs text-slate-600">
              <span>Opening Cash Float:</span>
              <span class="font-bold text-slate-900">${formatCurrency(openingFloat, symbol)}</span>
            </div>
            <div class="flex justify-between text-xs text-slate-600">
              <span>(+) Cash Sales:</span>
              <span class="font-bold text-slate-900">+${formatCurrency(summary.cashSales, symbol)}</span>
            </div>
            ${payIns > 0 ? `
              <div class="flex justify-between text-xs text-emerald-600">
                <span>(+) Pay-Ins (Added to Register):</span>
                <span class="font-bold">+${formatCurrency(payIns, symbol)}</span>
              </div>
            ` : ''}
            ${payOuts > 0 ? `
              <div class="flex justify-between text-xs text-red-500">
                <span>(-) Pay-Outs (Petty Cash & Tips):</span>
                <span class="font-bold">-${formatCurrency(payOuts, symbol)}</span>
              </div>
            ` : ''}
            ${drops > 0 ? `
              <div class="flex justify-between text-xs text-blue-600">
                <span>(-) Safe Drops (To Safe):</span>
                <span class="font-bold">-${formatCurrency(drops, symbol)}</span>
              </div>
            ` : ''}
            <div class="flex justify-between text-xs font-black text-slate-900 pt-1.5 border-t border-slate-200">
              <span>(=) Expected Cash in Drawer:</span>
              <span class="text-orange-600 font-extrabold">${formatCurrency(expectedDrawerCash, symbol)}</span>
            </div>
          `
        })}
      `}

      ${BoliCard({
        className: 'p-4 space-y-2 mb-5',
        content: `
          <div class="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-2 border-b pb-1">Payment Method Breakdown</div>
          <div class="flex justify-between text-xs text-slate-600">
            <span>💵 Primary Cash Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.primaryCashSales ?? summary.cashSales, symbol)}</span>
          </div>
          ${secInfo.enabled && summary.secondaryCashSales > 0 ? `
            <div class="flex justify-between text-xs text-purple-800">
              <span>💶 Secondary Cash Sales:</span>
              <span class="font-bold text-purple-900">${formatCurrency(summary.secondaryCashSales, secInfo.symbol)} (${secInfo.code})</span>
            </div>
          ` : ''}
          <div class="flex justify-between text-xs text-slate-600">
            <span>💳 Card Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.cardSales, symbol)}</span>
          </div>
          <div class="flex justify-between text-xs text-slate-600">
            <span>📱 QR Pay / Bank Sales:</span>
            <span class="font-bold text-slate-900">${formatCurrency(summary.qrSales, symbol)}</span>
          </div>

          <!-- EFTPOS / CARD TERMINAL BATCH RECONCILIATION -->
          <div class="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl space-y-1.5 mt-2">
            <div class="flex items-center justify-between border-b border-indigo-100 pb-1">
              <div class="font-black text-indigo-950 uppercase tracking-wider text-[10px] flex items-center gap-1">
                <span>💳</span>
                <span>EFTPOS Card Terminal Reconciliation</span>
              </div>
              <button
                type="button"
                id="open-card-settlement-from-closing-btn"
                class="px-2 py-0.5 rounded-lg text-[10px] font-black bg-indigo-600 hover:bg-indigo-700 text-white transition cursor-pointer flex items-center gap-1 shadow-2xs"
              >
                <span>Settle Batch ➔</span>
              </button>
            </div>
            ${(() => {
              const openBatch = store.getOpenCardBatch ? store.getOpenCardBatch('TERM-01') : null;
              if (!openBatch) return '';
              const isSettled = openBatch.status === 'SETTLED';
              return `
                <div class="flex items-center justify-between text-xs text-indigo-900">
                  <span>Batch ${openBatch.id} (${openBatch.terminalId}):</span>
                  <span class="font-bold">${formatCurrency(openBatch.totalAmount, symbol)} (${openBatch.totalCount} tx)</span>
                </div>
                <div class="flex items-center justify-between text-[10px] font-extrabold pt-0.5">
                  <span class="text-slate-500">Status:</span>
                  <span class="px-2 py-0.5 rounded-full ${isSettled ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800 animate-pulse'}">
                    ${isSettled ? '✓ Batch Balanced & Settled' : '⚠️ Settle Terminal Batch Before Close-Out'}
                  </span>
                </div>
              `;
            })()}
          </div>
          ${summary.totalTips > 0 ? `
            <div class="pt-3 border-t border-slate-200 mt-2 space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="font-extrabold text-amber-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <span class="text-base">☕</span>
                  <span>Staff Tip Pooling & Tip-Out</span>
                </div>
                <div class="flex items-center gap-1 bg-amber-100/70 p-0.5 rounded-xl border border-amber-200 text-[10px] font-black">
                  <button type="button" data-tip-mode-btn="equal" class="px-2 py-0.5 rounded-lg transition cursor-pointer ${tipMode === 'equal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}">Equal</button>
                  <button type="button" data-tip-mode-btn="role_split" class="px-2 py-0.5 rounded-lg transition cursor-pointer ${tipMode === 'role_split' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}">70/30 Role</button>
                  <button type="button" data-tip-mode-btn="hours_worked" class="px-2 py-0.5 rounded-lg transition cursor-pointer ${tipMode === 'hours_worked' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}">Hours</button>
                </div>
              </div>

              <div class="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1 text-xs">
                <div class="flex justify-between text-slate-600">
                  <span>Cash Tips (In Drawer):</span>
                  <span class="font-bold text-emerald-700">+${formatCurrency(summary.cashTips, symbol)}</span>
                </div>
                <div class="flex justify-between text-slate-600">
                  <span>Card Tips (Electronic):</span>
                  <span class="font-bold text-emerald-700">+${formatCurrency(summary.cardTips, symbol)}</span>
                </div>
                <div class="flex justify-between font-black text-slate-900 pt-1 border-t border-dashed border-amber-200">
                  <span>Total Tip Pool (${tipMode === 'role_split' ? '70% Floor / 30% Kitchen' : tipMode === 'hours_worked' ? 'Pro-Rata Hours' : 'Equal Split'}):</span>
                  <span class="font-black text-emerald-600">${formatCurrency(summary.totalTips, symbol)}</span>
                </div>
              </div>

              ${tipDist && tipDist.distributions ? `
                <div class="bg-white rounded-xl border border-amber-200/80 overflow-hidden text-xs shadow-xs">
                  <table class="w-full text-left">
                    <thead class="bg-amber-100/50 text-[10px] uppercase font-bold text-amber-900 border-b border-amber-200/80">
                      <tr>
                        <th class="py-1 px-3">Staff Member</th>
                        <th class="py-1 px-2">Role</th>
                        <th class="py-1 px-2 text-center">Share</th>
                        <th class="py-1 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-amber-100 font-medium">
                      ${tipDist.distributions.map(d => `
                        <tr>
                          <td class="py-1.5 px-3 font-bold text-slate-900">${d.name}</td>
                          <td class="py-1.5 px-2"><span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-slate-100 text-slate-700 uppercase">${d.role}</span></td>
                          <td class="py-1.5 px-2 text-center text-slate-600 text-[11px] font-bold">${d.sharePercent}% ${d.hours ? `<span class="text-[9px] text-slate-400">(${d.hours}h)</span>` : ''}</td>
                          <td class="py-1.5 px-3 text-right font-black text-emerald-700">${formatCurrency(d.amount, symbol)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              ` : ''}

              <div class="flex items-center justify-between pt-1 gap-2">
                <button
                  type="button"
                  id="print-tip-voucher-btn"
                  class="h-8 px-3 rounded-xl border border-amber-300 bg-white text-amber-900 text-xs font-bold hover:bg-amber-100 transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <span>🖨️</span>
                  <span>Print Tip Voucher</span>
                </button>

                ${tipPaidOut ? `
                  <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100/90 border border-emerald-300 text-emerald-900 text-xs font-extrabold">
                    <span>✓</span>
                    <span>Tips Paid Out (-${formatCurrency(summary.totalTips, symbol)})</span>
                  </div>
                ` : `
                  <button
                    type="button"
                    id="payout-tips-btn"
                    class="h-8 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-black shadow-xs shadow-orange-500/20 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <span>💸</span>
                    <span>Record Tip Cash Payout (${formatCurrency(summary.totalTips, symbol)})</span>
                  </button>
                `}
              </div>
            </div>
          ` : ''}
        `
      })}

      <!-- Physical Drawer Count Input -->
      ${secInfo.enabled ? `
        ${BoliCard({
          className: 'p-5 bg-orange-50/50 border-orange-100 space-y-3',
          content: `
            <div class="flex items-center justify-between">
              <label class="block text-xs font-extrabold text-orange-900 uppercase tracking-wider">
                Counted Cash in Drawers
              </label>
              <span class="text-[10px] font-bold text-orange-700">Dual Trays</span>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="p-3 bg-white rounded-xl border border-orange-200">
                <div class="text-[10px] font-bold text-slate-500 uppercase mb-1">Primary Counted (${symbol})</div>
                <div class="flex items-center gap-2">
                  <span class="text-base font-extrabold text-slate-400">${symbol}</span>
                  ${BoliInput({ id: 'drawer-cash-input', label: '', value: actualCashCount, className: 'flex-1 text-base font-extrabold', type: 'number' })}
                </div>
                <div class="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-slate-100 mt-2">
                  <span class="text-slate-500">Variance:</span>
                  <span id="drawer-variance-text" class="${isMatched ? 'text-emerald-600' : variance > 0 ? 'text-blue-600' : 'text-red-500'} font-extrabold">
                    ${isMatched ? '✓ Match' : `${variance > 0 ? '+' : ''}${formatCurrency(variance, symbol)}`}
                  </span>
                </div>
              </div>

              <div class="p-3 bg-purple-50/40 rounded-xl border border-purple-200">
                <div class="text-[10px] font-bold text-purple-700 uppercase mb-1">Secondary Counted (${secInfo.code})</div>
                <div class="flex items-center gap-2">
                  <span class="text-base font-extrabold text-purple-600">${secInfo.symbol}</span>
                  ${BoliInput({ id: 'drawer-secondary-cash-input', label: '', value: actualSecondaryCashCount, className: 'flex-1 text-base font-extrabold', type: 'number' })}
                </div>
                <div class="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-purple-100 mt-2">
                  <span class="text-slate-500">Variance:</span>
                  <span id="drawer-secondary-variance-text" class="${isMatchedSec ? 'text-emerald-600' : varianceSec > 0 ? 'text-blue-600' : 'text-red-500'} font-extrabold">
                    ${isMatchedSec ? '✓ Match' : `${varianceSec > 0 ? '+' : ''}${formatCurrency(varianceSec, secInfo.symbol)}`}
                  </span>
                </div>
              </div>
            </div>

            <button type="button" id="toggle-closing-count-btn" class="w-full h-10 rounded-xl border border-orange-300 bg-white text-orange-700 text-xs font-extrabold hover:bg-orange-50 transition cursor-pointer">
              💵 Count by Denominations
            </button>
            <div id="closing-count-wrap" class="hidden">
              ${BoliCashCount({
                denominations,
                secondaryDenominations,
                symbol,
                secondarySymbol: secInfo.symbol,
                secondaryCode: secInfo.code,
                secondaryEnabled: true,
                exchangeRate: secInfo.rate
              })}
            </div>
          `
        })}
      ` : `
        ${BoliCard({
          className: 'p-5 bg-orange-50/50 border-orange-100 space-y-3',
          content: `
            <label class="block text-xs font-extrabold text-orange-900 uppercase tracking-wider">
              Counted Cash in Drawer
            </label>
            <div class="flex items-center gap-2">
              <span class="text-xl font-extrabold text-slate-500 pl-2">${symbol}</span>
              ${BoliInput({ id: 'drawer-cash-input', label: '', value: actualCashCount, className: 'flex-1 text-lg font-extrabold', type: 'number' })}
            </div>
            <div class="flex items-center justify-between text-xs font-bold pt-2">
              <span>Variance (Over / Short):</span>
              <span id="drawer-variance-text" class="${isMatched ? 'text-emerald-600' : variance > 0 ? 'text-blue-600' : 'text-red-500'} text-sm font-extrabold">
                ${isMatched ? '✓ Exact Match' : `${variance > 0 ? '+' : ''}${formatCurrency(variance, symbol)}`}
              </span>
            </div>

            <button type="button" id="toggle-closing-count-btn" class="w-full h-10 rounded-xl border border-orange-300 bg-white text-orange-700 text-xs font-extrabold hover:bg-orange-50 transition cursor-pointer">
              💵 Count by Denominations
            </button>
            <div id="closing-count-wrap" class="hidden">
              ${BoliCashCount({ denominations, symbol })}
            </div>
          `
        })}
      `}

      ${BoliInput({ id: 'closing-notes-input', label: 'Closing Notes', placeholder: 'e.g. End of day shift closing notes...', className: 'mt-4' })}
    `;
  };

  const attachListeners = () => {
    document.getElementById('cancel-closing-btn')?.addEventListener('click', closeBoliModal);

    const notesInput = document.getElementById('closing-notes-input');
    if (notesInput && closingNotes) {
      notesInput.value = closingNotes;
    }

    const updateVariance = () => {
      const variance = Math.round((actualCashCount - expectedPrimaryCash) * 100) / 100;
      const isMatched = Math.abs(variance) < 0.01;
      const el = document.getElementById('drawer-variance-text');
      if (el) {
        el.textContent = isMatched ? '✓ Match' : `${variance > 0 ? '+' : ''}${formatCurrency(variance, symbol)}`;
        el.className = isMatched
          ? 'text-emerald-600 font-extrabold'
          : variance > 0
            ? 'text-blue-600 font-extrabold'
            : 'text-red-500 font-extrabold';
      }

      if (secInfo.enabled) {
        const varianceSec = Math.round((actualSecondaryCashCount - expectedSecondaryCash) * 100) / 100;
        const isMatchedSec = Math.abs(varianceSec) < 0.01;
        const elSec = document.getElementById('drawer-secondary-variance-text');
        if (elSec) {
          elSec.textContent = isMatchedSec ? '✓ Match' : `${varianceSec > 0 ? '+' : ''}${formatCurrency(varianceSec, secInfo.symbol)}`;
          elSec.className = isMatchedSec
            ? 'text-emerald-600 font-extrabold'
            : varianceSec > 0
              ? 'text-blue-600 font-extrabold'
              : 'text-red-500 font-extrabold';
        }
      }
    };

    document.querySelectorAll('[data-tip-mode-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        tipMode = btn.getAttribute('data-tip-mode-btn');
        renderModal();
      });
    });

    document.getElementById('print-tip-voucher-btn')?.addEventListener('click', () => {
      const tipData = store.getTipPoolDistribution ? store.getTipPoolDistribution({ mode: tipMode }) : null;
      if (tipData) openTipVoucherModal(tipData);
    });

    document.getElementById('open-card-settlement-from-closing-btn')?.addEventListener('click', () => {
      openCardSettlementModal();
    });

    document.getElementById('payout-tips-btn')?.addEventListener('click', () => {
      if (tipPaidOut) return;
      shiftManager.recordCashMovement({
        type: 'PAY_OUT',
        amount: summary.totalTips,
        currency: 'PRIMARY',
        reason: `Staff Tip-Out (${tipMode.toUpperCase()} Split)`
      });
      thermalHardware.kickDrawer();
      tipPaidOut = true;
      toast.success(`Recorded ${formatCurrency(summary.totalTips, symbol)} tip payout from cash drawer!`);
      actualCashCount = shiftManager.getExpectedDrawerCash(summary.primaryCashSales ?? summary.cashSales);
      renderModal();
    });

    const cashInput = document.getElementById('drawer-cash-input');
    if (cashInput) {
      cashInput.addEventListener('input', (e) => {
        actualCashCount = parseFloat(e.target.value) || 0;
        updateVariance();
      });
    }

    const secCashInput = document.getElementById('drawer-secondary-cash-input');
    if (secCashInput) {
      secCashInput.addEventListener('input', (e) => {
        actualSecondaryCashCount = parseFloat(e.target.value) || 0;
        updateVariance();
      });
    }

    const toggleBtn = document.getElementById('toggle-closing-count-btn');
    const countWrap = document.getElementById('closing-count-wrap');
    toggleBtn?.addEventListener('click', () => {
      if (!countWrap) return;
      const hidden = countWrap.classList.toggle('hidden');
      toggleBtn.textContent = hidden ? '💵 Count by Denominations' : '▲ Hide Cash Count';
      if (!hidden) {
        attachCashCount(countWrap, {
          symbol,
          secondarySymbol: secInfo.symbol,
          secondaryRate: secInfo.rate,
          onTotal: (res) => {
            const pri = typeof res === 'object' ? res.primaryTotal : res;
            const sec = typeof res === 'object' ? res.secondaryTotal : 0;
            actualCashCount = pri;
            actualSecondaryCashCount = sec;

            cashCounts = [...countWrap.querySelectorAll('[data-cash-currency="pri"], [data-cash-denom-value]:not([data-cash-currency="sec"])')]
              .map(inp => ({
                value: parseFloat(inp.getAttribute('data-cash-denom-value')) || 0,
                qty: parseFloat(inp.value) || 0,
                currency: 'PRIMARY'
              }))
              .filter(c => c.qty > 0);

            secondaryCashCounts = [...countWrap.querySelectorAll('[data-cash-currency="sec"]')]
              .map(inp => ({
                value: parseFloat(inp.getAttribute('data-cash-denom-value')) || 0,
                qty: parseFloat(inp.value) || 0,
                currency: 'SECONDARY'
              }))
              .filter(c => c.qty > 0);

            if (cashInput) cashInput.value = String(Math.round(pri * 100) / 100);
            if (secCashInput) secCashInput.value = String(Math.round(sec * 100) / 100);
            updateVariance();
          },
        });
      }
    });

    document.getElementById('confirm-closing-btn')?.addEventListener('click', () => {
      const finalNotes = document.getElementById('closing-notes-input')?.value || closingNotes || 'Shift Closed';
      const reportId = generateZReportId();

      // Aggregate products sold breakdown for the day/shift
      const productMap = {};
      (store.orders || []).forEach(order => {
        if (order.status === 'CANCELLED') return;
        (order.items || []).forEach(item => {
          const name = item.name || 'Menu Item';
          const qty = Number(item.qty || item.quantity || 1);
          const price = Number(item.price || 0);
          const tot = Number(item.total || (price * qty));
          if (!productMap[name]) productMap[name] = { name, qty: 0, revenue: 0 };
          productMap[name].qty += qty;
          productMap[name].revenue += tot;
        });
      });
      const productsSold = Object.values(productMap).sort((a, b) => b.qty - a.qty);
      const expectedDrawerCash = expectedPrimaryCash;
      const expectedDrawerCashSec = expectedSecondaryCash;
      const closingVariance = Math.round((actualCashCount - expectedDrawerCash) * 100) / 100;
      const closingVarianceSec = Math.round((actualSecondaryCashCount - expectedDrawerCashSec) * 100) / 100;
      const tipDist = store.getTipPoolDistribution ? store.getTipPoolDistribution({ mode: tipMode }) : null;

      const closingRecord = {
        reportId,
        timestamp: new Date().toISOString(),
        counterName: store.settings.counterName || 'Express Register 01',
        totalRevenue: summary.totalRevenue,
        orderCount: summary.orderCount,
        openingFloat,
        openingFloatSecondary,
        cashSales: summary.primaryCashSales ?? summary.cashSales,
        secondaryCashSales: summary.secondaryCashSales || 0,
        payIns: shiftManager.getTotalPayIns('PRIMARY'),
        payOuts: shiftManager.getTotalPayOuts('PRIMARY'),
        safeDrops: shiftManager.getTotalDrops('PRIMARY'),
        payInsSecondary: shiftManager.getTotalPayIns('SECONDARY'),
        payOutsSecondary: shiftManager.getTotalPayOuts('SECONDARY'),
        safeDropsSecondary: shiftManager.getTotalDrops('SECONDARY'),
        cashExpected: expectedDrawerCash,
        cashCounted: actualCashCount,
        variance: closingVariance,
        cashExpectedSecondary: expectedDrawerCashSec,
        cashCountedSecondary: actualSecondaryCashCount,
        varianceSecondary: closingVarianceSec,
        notes: finalNotes,
        cashCounts,
        secondaryCashCounts,
        secondaryCurrencyCode: secInfo.code,
        secondaryCurrencySymbol: secInfo.symbol,
        secondaryCurrencyEnabled: secInfo.enabled,
        productsSold,
        tipPoolMode: tipMode,
        tipPaidOut,
        tipDistribution: tipDist ? tipDist.distributions : [],
      };

      store.recordDailyClosing(closingRecord);
      shiftManager.closeShift({
        closingFloat: actualCashCount,
        closingFloatSecondary: actualSecondaryCashCount,
        notes: finalNotes,
        salesSummary: closingRecord
      });
      bus.emit(EVENTS.SHIFT_ENDED, closingRecord);
      closeBoliModal();

      // Automatically dispatch daily Z-report to the store owner's email via Mailgun API
      api.sendDailyZReport({
        reportId,
        timestamp: closingRecord.timestamp,
        shopName: store.settings.shopName || 'BoliFlow Cafe & Takeout',
        counterName: closingRecord.counterName,
        currencySymbol: symbol,
        totalRevenue: summary.totalRevenue,
        totalGross: summary.totalGross,
        totalDiscount: summary.totalDiscount,
        totalTax: summary.totalTax,
        serviceCharge: summary.totalServiceCharge,
        netSales: summary.netSales,
        orderCount: summary.orderCount,
        cashExpected: summary.cashSales,
        cashCounted: actualCashCount,
        variance: closingRecord.variance,
        cashCounts,
        paymentBreakdown: [
          { method: 'Cash', total: summary.cashSales },
          { method: 'Card', total: summary.cardSales },
          { method: 'QR Pay', total: summary.qrSales },
        ],
        productsSold,
        notes: finalNotes,
      }).then((res) => {
        console.log('[Closing] Daily Z-Report & product breakdown sent to owner via Mailgun:', res);
      }).catch((err) => {
        console.warn('[Closing] Z-Report email dispatch:', err.message);
      });

      // Print Z-Report Slip
      printZReport(closingRecord, summary);
    });
  };

  const renderModal = () => {
    const notesEl = document.getElementById('closing-notes-input');
    if (notesEl) closingNotes = notesEl.value;

    const footer = `
      <div class="flex gap-3">
        ${BoliButton({ id: 'cancel-closing-btn', label: 'Cancel', variant: 'secondary' })}
        ${BoliButton({ id: 'confirm-closing-btn', label: 'Close Register & Email Owner Z-Report', variant: 'primary', className: 'flex-1' })}
      </div>
    `;

    openBoliModalWithFooter({
      id: 'closing-modal',
      title: 'Daily Register Closing (Z-Report)',
      content: renderContent(),
      footer,
      size: 'lg'
    });

    attachListeners();
  };

  renderModal();
}

export function openTipVoucherModal(tipData) {
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const shopName = settings.shopName || 'BoliFlow Cafe';

  const rowsHtml = (tipData.distributions || []).map(d => `
    <div class="py-2 border-b border-dashed border-slate-200 flex justify-between items-center text-xs">
      <div>
        <div class="font-bold text-slate-900">${d.name}</div>
        <div class="text-[10px] text-slate-500 uppercase">${d.role} • ${d.sharePercent}% share ${d.hours ? `(${d.hours}h)` : ''}</div>
      </div>
      <div class="text-right">
        <div class="font-black text-emerald-700">${formatCurrency(d.amount, symbol)}</div>
        <div class="text-[9px] text-slate-400 mt-0.5">Sign: _________</div>
      </div>
    </div>
  `).join('');

  const content = `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-4 border-b border-dashed border-slate-300">
        <div class="text-xl font-extrabold uppercase text-slate-900 mb-1">${shopName}</div>
        <div class="text-xs font-bold text-orange-600 uppercase">STAFF TIP-OUT VOUCHER</div>
        <div class="text-[11px] text-slate-500">${formatDate(new Date().toISOString(), true)}</div>
        <div class="text-[10px] text-slate-500 mt-1 uppercase">Method: ${tipData.mode.replace('_', ' ').toUpperCase()}</div>
      </div>

      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1">
        <div class="flex justify-between"><span>Total Tips Pooled:</span><span class="font-bold text-slate-900">${formatCurrency(tipData.totalTips, symbol)}</span></div>
        <div class="flex justify-between"><span>Cash Tips (In Drawer):</span><span>${formatCurrency(tipData.cashTips, symbol)}</span></div>
        <div class="flex justify-between"><span>Card Tips (Electronic):</span><span>${formatCurrency(tipData.cardTips, symbol)}</span></div>
      </div>

      <div class="py-2">
        <div class="text-[11px] font-bold uppercase text-slate-400 pb-1 border-b border-slate-200">Staff Distribution</div>
        ${rowsHtml}
      </div>

      <div class="pt-3 border-t border-dashed border-slate-300 space-y-3">
        <div class="text-xs font-bold flex justify-between">
          <span>Total Distributed:</span>
          <span class="font-black text-emerald-600">${formatCurrency(tipData.totalTips, symbol)}</span>
        </div>
        <div class="pt-3 text-left text-[10px] text-slate-500 space-y-1.5 border-t border-slate-100">
          <div>Manager Sign: _________________________</div>
          <div>Shift Date: ${new Date().toLocaleDateString()}</div>
        </div>
      </div>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'tip-voucher-modal',
    title: 'Staff Tip-Out Voucher',
    content,
    footer: `
      <div class="flex gap-2 justify-end">
        ${BoliButton({ id: 'close-voucher-btn', label: 'Close', variant: 'secondary' })}
        ${BoliButton({ id: 'print-voucher-btn', label: '🖨️ Print Slip', variant: 'primary' })}
      </div>
    `,
    size: 'md'
  });

  document.getElementById('close-voucher-btn')?.addEventListener('click', () => {
    closeBoliModal();
    openDailyClosingModal();
  });
  document.getElementById('print-voucher-btn')?.addEventListener('click', () => {
    window.print();
  });
}

function printZReport(closingRecord, summary) {
  const settings = store.settings;
  const symbol = settings.currencySymbol || '$';
  const activeOutlet = (store.outlets || []).find(o => o.id === settings.activeOutletId);
  const logoUrl = activeOutlet?.logo || settings.shopLogo || '';
  const shopName = activeOutlet?.name || settings.shopName || 'BoliFlow Cafe';

  const productsRows = (closingRecord.productsSold && closingRecord.productsSold.length > 0)
    ? closingRecord.productsSold.slice(0, 10).map((p, idx) => `
      <div class="flex justify-between py-0.5 text-[11px]">
        <span class="truncate pr-2">#${idx + 1} ${p.name} (x${p.qty})</span>
        <span class="font-bold shrink-0">${formatCurrency(p.revenue, symbol)}</span>
      </div>
    `).join('')
    : '<div class="text-center text-[11px] text-slate-400 py-1">No items recorded</div>';

  const zReportHtml = `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-4 border-b border-dashed border-slate-300">
        ${logoUrl ? `
          <div class="flex justify-center mb-2.5">
            <img src="${logoUrl}" alt="${shopName}" class="receipt-logo max-h-12 max-w-[140px] object-contain mx-auto" />
          </div>
        ` : ''}
        <div class="text-xl font-extrabold uppercase text-slate-900 mb-1">${shopName}</div>
        ${settings.tinNumber ? `<div class="text-xs font-bold text-slate-700 tracking-wider">TIN: ${settings.tinNumber}</div>` : ''}
        <div class="text-xs font-bold text-slate-700 uppercase">Z-REPORT (DAILY CLOSING)</div>
        <div class="text-[11px] text-slate-500">${formatDate(closingRecord.timestamp, true)}</div>
        <div class="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
          ✉️ Sent to Owner Email via Mailgun
        </div>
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
        <div class="flex justify-between"><span>${settings.taxLabel || 'Tax'} Collected:</span><span>${formatCurrency(summary.totalTax, symbol)}</span></div>
        ${summary.totalServiceCharge > 0 ? `<div class="flex justify-between"><span>Service Charge (${settings.serviceChargeRate || 0}%):</span><span>${formatCurrency(summary.totalServiceCharge, symbol)}</span></div>` : ''}
        ${summary.totalTips > 0 ? `<div class="flex justify-between text-emerald-600 font-bold"><span>Staff Tips Collected:</span><span>+${formatCurrency(summary.totalTips, symbol)}</span></div>` : ''}
        <div class="flex justify-between text-sm font-extrabold border-t pt-1"><span>TOTAL REVENUE:</span><span>${formatCurrency(summary.totalRevenue, symbol)}</span></div>
      </div>

      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1">
        <div class="font-bold text-[11px] uppercase mb-1">Primary Cash Drawer (${symbol}):</div>
        <div class="flex justify-between"><span>Expected Cash:</span><span>${formatCurrency(closingRecord.cashExpected, symbol)}</span></div>
        <div class="flex justify-between"><span>Counted Cash:</span><span>${formatCurrency(closingRecord.cashCounted, symbol)}</span></div>
        <div class="flex justify-between font-bold"><span>Variance:</span><span>${formatCurrency(closingRecord.variance, symbol)}</span></div>
      </div>

      ${closingRecord.secondaryCurrencyEnabled ? `
        <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1">
          <div class="font-bold text-[11px] uppercase mb-1 text-purple-900">Secondary Cash Drawer (${closingRecord.secondaryCurrencyCode || 'SEC'}):</div>
          <div class="flex justify-between"><span>Expected Cash:</span><span>${formatCurrency(closingRecord.cashExpectedSecondary || 0, closingRecord.secondaryCurrencySymbol || '€')}</span></div>
          <div class="flex justify-between"><span>Counted Cash:</span><span>${formatCurrency(closingRecord.cashCountedSecondary || 0, closingRecord.secondaryCurrencySymbol || '€')}</span></div>
          <div class="flex justify-between font-bold"><span>Variance:</span><span>${formatCurrency(closingRecord.varianceSecondary || 0, closingRecord.secondaryCurrencySymbol || '€')}</span></div>
        </div>
      ` : ''}

      ${closingRecord.cashCounts && closingRecord.cashCounts.length > 0 ? `
        <div class="py-3 border-b border-dashed border-slate-300">
          <div class="font-bold text-[11px] uppercase mb-1.5">Primary Cash Breakdown:</div>
          ${closingRecord.cashCounts.map(c => `
            <div class="flex justify-between py-0.5 text-[11px]">
              <span>${formatCurrency(c.value, symbol)} × ${c.qty}</span>
              <span class="font-bold">${formatCurrency(Math.round(c.value * c.qty * 100) / 100, symbol)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${closingRecord.secondaryCashCounts && closingRecord.secondaryCashCounts.length > 0 ? `
        <div class="py-3 border-b border-dashed border-slate-300">
          <div class="font-bold text-[11px] uppercase mb-1.5 text-purple-900">Secondary Cash Breakdown (${closingRecord.secondaryCurrencyCode || 'SEC'}):</div>
          ${closingRecord.secondaryCashCounts.map(c => `
            <div class="flex justify-between py-0.5 text-[11px]">
              <span>${formatCurrency(c.value, closingRecord.secondaryCurrencySymbol || '€')} × ${c.qty}</span>
              <span class="font-bold">${formatCurrency(Math.round(c.value * c.qty * 100) / 100, closingRecord.secondaryCurrencySymbol || '€')}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <!-- PRODUCTS SOLD SUMMARY ON RECEIPT -->
      <div class="py-3 border-b border-dashed border-slate-300">
        <div class="font-bold text-[11px] uppercase mb-1.5">Products Sold:</div>
        ${productsRows}
      </div>

      <div class="pt-4 text-center text-xs text-slate-400">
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
