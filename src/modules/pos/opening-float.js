// BoliFlow POS — Opening Float & Drawer Cash Movements Module
// Records opening cash float, mid-shift petty cash pay-ins/pay-outs, and safe drops
// Uses BoliDesign System components and integrates with thermal hardware kick

import { Persistence, STORAGE_KEYS } from '../../core/persistence.js';
import { bus, EVENTS } from '../../core/events.js';
import { BoliInput } from '../../ui/input.js';
import { BoliButton } from '../../ui/button.js';
import { BoliCard } from '../../ui/card.js';
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { store } from '../../../js/store.js';
import { toast } from '../../../js/toast.js';
import { formatCurrency, formatDate } from '../../../js/utils/formatters.js';
import { thermalHardware } from '../../../js/utils/escpos.js';
import { getDenominations, getSecondaryDenominations, BoliCashCount, attachCashCount } from './cash-count.js';

const shiftPersistence = new Persistence(STORAGE_KEYS.SHIFTS);

class ShiftManager {
  constructor() {
    this.shifts = shiftPersistence.load([]);
    this.currentShift = this.getCurrentShift();
    if (this.currentShift && !this.currentShift.cashMovements) {
      this.currentShift.cashMovements = [];
    }
  }

  startShift({ openingFloat = 0, openingFloatSecondary = 0, cashierName = 'Cashier', counterName = 'Register 01' }) {
    if (this.currentShift && this.currentShift.status === 'OPEN') {
      console.warn('A shift is already open. Close it first.');
      return null;
    }

    const shift = {
      id: `SHIFT-${Date.now().toString(36).toUpperCase()}`,
      cashierName,
      counterName,
      openingFloat: Number(openingFloat) || 0,
      openingFloatSecondary: Number(openingFloatSecondary) || 0,
      cashMovements: [],
      status: 'OPEN',
      startedAt: new Date().toISOString(),
      closedAt: null,
      closingFloat: null,
      closingFloatSecondary: null,
      variance: null,
      varianceSecondary: null,
      notes: '',
      salesSummary: null
    };

    this.shifts.unshift(shift);
    this.currentShift = shift;
    this.save();
    bus.emit(EVENTS.SHIFT_STARTED, { shift });
    return shift;
  }

  recordCashMovement({ type = 'PAY_OUT', amount = 0, currency = 'PRIMARY', reason = '', cashierName = '' }) {
    if (!this.currentShift || this.currentShift.status !== 'OPEN') {
      throw new Error('No active shift is open. Open a shift first.');
    }

    const numAmount = Math.round((Number(amount) || 0) * 100) / 100;
    if (numAmount <= 0) {
      throw new Error('Amount must be greater than zero.');
    }

    if (!this.currentShift.cashMovements) {
      this.currentShift.cashMovements = [];
    }

    const curr = currency === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY';

    const movement = {
      id: `CM-${Date.now().toString(36).toUpperCase()}`,
      type: type.toUpperCase(), // 'PAY_OUT', 'PAY_IN', 'DROP'
      amount: numAmount,
      currency: curr,
      reason: reason || (type === 'PAY_OUT' ? 'Petty Cash Expense' : type === 'PAY_IN' ? 'Change Added' : 'Safe Drop'),
      cashierName: cashierName || this.currentShift.cashierName || 'Cashier',
      timestamp: new Date().toISOString()
    };

    this.currentShift.cashMovements.unshift(movement);
    this.save();
    bus.emit('DRAWER_MOVEMENT', { movement, shift: this.currentShift });
    return movement;
  }

  getCashMovements() {
    return this.currentShift?.cashMovements || [];
  }

  getTotalPayIns(currency = 'PRIMARY') {
    return this.getCashMovements()
      .filter(m => m.type === 'PAY_IN' && (m.currency || 'PRIMARY') === currency)
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  }

  getTotalPayOuts(currency = 'PRIMARY') {
    return this.getCashMovements()
      .filter(m => m.type === 'PAY_OUT' && (m.currency || 'PRIMARY') === currency)
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  }

  getTotalDrops(currency = 'PRIMARY') {
    return this.getCashMovements()
      .filter(m => m.type === 'DROP' && (m.currency || 'PRIMARY') === currency)
      .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  }

  getNetMovements(currency = 'PRIMARY') {
    return this.getTotalPayIns(currency) - this.getTotalPayOuts(currency) - this.getTotalDrops(currency);
  }

  getExpectedDrawerCash(cashSales = 0) {
    const opening = Number(this.currentShift?.openingFloat || 0);
    return Math.round((opening + Number(cashSales || 0) + this.getNetMovements('PRIMARY')) * 100) / 100;
  }

  getExpectedSecondaryDrawerCash(secondaryCashSales = 0) {
    const opening = Number(this.currentShift?.openingFloatSecondary || 0);
    return Math.round((opening + Number(secondaryCashSales || 0) + this.getNetMovements('SECONDARY')) * 100) / 100;
  }

  closeShift({ closingFloat = 0, closingFloatSecondary = 0, notes = '', salesSummary = null }) {
    if (!this.currentShift || this.currentShift.status !== 'OPEN') return null;

    const cashSales = Number(salesSummary?.primaryCashSales ?? salesSummary?.cashSales ?? 0);
    const cashSalesSecondary = Number(salesSummary?.secondaryCashSales ?? 0);
    const expectedCash = this.getExpectedDrawerCash(cashSales);
    const expectedCashSecondary = this.getExpectedSecondaryDrawerCash(cashSalesSecondary);
    const countedFloat = Number(closingFloat) || 0;
    const countedFloatSecondary = Number(closingFloatSecondary) || 0;
    const variance = Math.round((countedFloat - expectedCash) * 100) / 100;
    const varianceSecondary = Math.round((countedFloatSecondary - expectedCashSecondary) * 100) / 100;

    this.currentShift.status = 'CLOSED';
    this.currentShift.closedAt = new Date().toISOString();
    this.currentShift.closingFloat = countedFloat;
    this.currentShift.closingFloatSecondary = countedFloatSecondary;
    this.currentShift.variance = variance;
    this.currentShift.varianceSecondary = varianceSecondary;
    this.currentShift.notes = notes;
    this.currentShift.salesSummary = {
      ...salesSummary,
      openingFloat: this.currentShift.openingFloat,
      openingFloatSecondary: this.currentShift.openingFloatSecondary || 0,
      payIns: this.getTotalPayIns('PRIMARY'),
      payOuts: this.getTotalPayOuts('PRIMARY'),
      safeDrops: this.getTotalDrops('PRIMARY'),
      payInsSecondary: this.getTotalPayIns('SECONDARY'),
      payOutsSecondary: this.getTotalPayOuts('SECONDARY'),
      safeDropsSecondary: this.getTotalDrops('SECONDARY'),
      expectedCash,
      expectedCashSecondary,
      varianceSecondary,
      cashMovements: this.getCashMovements()
    };

    const closed = this.currentShift;
    this.currentShift = null;
    this.save();
    bus.emit(EVENTS.SHIFT_ENDED, { shift: closed });
    return closed;
  }

  getCurrentShift() {
    return this.shifts.find(s => s.status === 'OPEN') || null;
  }

  isShiftOpen() {
    return this.currentShift !== null;
  }

  getShifts() {
    return [...this.shifts];
  }

  getShiftHistory() {
    return this.shifts.filter(s => s.status === 'CLOSED');
  }

  save() {
    shiftPersistence.save(this.shifts);
  }
}

export const shiftManager = new ShiftManager();

/**
 * Opening Float modal at the start of a shift
 */
export function openOpeningFloatModal({ symbol = '$', onStart = null }) {
  const denominations = getDenominations(store.settings).filter(d => d.enabled !== false);
  const secondaryDenominations = getSecondaryDenominations(store.settings).filter(d => d.enabled !== false);
  const secInfo = store.getSecondaryCurrencyInfo();

  const content = `
    <div class="space-y-4">
      ${BoliInput({ id: 'cashier-name-input', label: 'Cashier Name', value: 'Cashier' })}
      ${BoliInput({ id: 'counter-name-input', label: 'Counter / Register', value: 'Express Register 01' })}

      ${BoliCard({
        className: 'p-4 bg-emerald-50/50 border-emerald-100 space-y-3',
        content: `
          <div class="flex items-center justify-between">
            <label class="block text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
              Opening Cash Float
            </label>
            ${secInfo.enabled ? `
              <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800">
                Dual Trays (${symbol} & ${secInfo.code})
              </span>
            ` : ''}
          </div>

          <div class="grid ${secInfo.enabled ? 'grid-cols-2' : 'grid-cols-1'} gap-3">
            <div>
              <div class="text-[10px] font-bold text-slate-500 uppercase mb-1">Primary Float (${symbol})</div>
              <div class="flex items-center gap-2">
                <span class="text-lg font-extrabold text-slate-500 pl-1">${symbol}</span>
                ${BoliInput({ id: 'opening-float-input', label: '', value: '500', type: 'number', className: 'flex-1 text-base font-extrabold' })}
              </div>
            </div>

            ${secInfo.enabled ? `
              <div>
                <div class="text-[10px] font-bold text-purple-700 uppercase mb-1">Secondary Float (${secInfo.code})</div>
                <div class="flex items-center gap-2">
                  <span class="text-lg font-extrabold text-purple-700 pl-1">${secInfo.symbol}</span>
                  ${BoliInput({ id: 'opening-float-secondary-input', label: '', value: '100', type: 'number', className: 'flex-1 text-base font-extrabold' })}
                </div>
              </div>
            ` : ''}
          </div>

          <button type="button" id="toggle-float-count-btn" class="w-full h-10 rounded-xl border border-emerald-300 bg-white text-emerald-700 text-xs font-extrabold hover:bg-emerald-50 transition cursor-pointer">
            💵 Count by Denominations
          </button>
          <div id="float-count-wrap" class="hidden">
            ${BoliCashCount({
              denominations,
              secondaryDenominations,
              symbol,
              secondarySymbol: secInfo.symbol,
              secondaryCode: secInfo.code,
              secondaryEnabled: secInfo.enabled,
              exchangeRate: secInfo.rate
            })}
          </div>

          <p class="text-[11px] text-emerald-700 font-medium">Recorded at register open for accurate daily Z-reports</p>
        `
      })}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-float-btn', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'start-shift-btn', label: 'Start Shift →', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'opening-float-modal',
    title: 'Start Register Shift',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-float-btn')?.addEventListener('click', closeBoliModal);

    const toggleBtn = document.getElementById('toggle-float-count-btn');
    const countWrap = document.getElementById('float-count-wrap');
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
            const priInput = document.getElementById('opening-float-input');
            const secInput = document.getElementById('opening-float-secondary-input');
            if (priInput) priInput.value = String(Math.round(pri * 100) / 100);
            if (secInput) secInput.value = String(Math.round(sec * 100) / 100);
          }
        });
      }
    });

    document.getElementById('start-shift-btn')?.addEventListener('click', () => {
      const cashierName = document.getElementById('cashier-name-input')?.value || 'Cashier';
      const counterName = document.getElementById('counter-name-input')?.value || 'Register 01';
      const openingFloat = parseFloat(document.getElementById('opening-float-input')?.value) || 0;
      const openingFloatSecondary = parseFloat(document.getElementById('opening-float-secondary-input')?.value) || 0;

      const shift = shiftManager.startShift({ openingFloat, openingFloatSecondary, cashierName, counterName });
      if (shift) {
        closeBoliModal();
        const msg = secInfo.enabled
          ? `Shift started with ${formatCurrency(openingFloat, symbol)} & ${formatCurrency(openingFloatSecondary, secInfo.symbol)} (${secInfo.code}) opening float`
          : `Shift started with ${formatCurrency(openingFloat, symbol)} opening float`;
        toast.success(msg);
        if (onStart) onStart(shift);
      }
    });
  }, 0);
}

/**
 * Mid-Shift Drawer Cash Movements Modal (Pay-Out, Pay-In, Safe Drop, Kick Drawer)
 */
export function openDrawerActionsModal() {
  if (!shiftManager.isShiftOpen()) {
    openOpeningFloatModal({
      symbol: store.settings.currencySymbol || '$',
      onStart: () => openDrawerActionsModal()
    });
    return;
  }

  const symbol = store.settings.currencySymbol || '$';
  const secInfo = store.getSecondaryCurrencyInfo();
  const shift = shiftManager.getCurrentShift();
  const summary = store.getDailySalesSummary();
  const openingFloat = Number(shift.openingFloat || 0);
  const openingFloatSecondary = Number(shift.openingFloatSecondary || 0);

  const expectedCashPrimary = shiftManager.getExpectedDrawerCash(summary.primaryCashSales ?? summary.cashSales);
  const expectedCashSecondary = shiftManager.getExpectedSecondaryDrawerCash(summary.secondaryCashSales || 0);
  const recentMovements = shiftManager.getCashMovements().slice(0, 5);

  let activeTab = 'PAY_OUT'; // 'PAY_OUT', 'PAY_IN', 'DROP'
  let activeCurrency = 'PRIMARY'; // 'PRIMARY', 'SECONDARY'

  const renderContent = () => {
    const currSym = activeCurrency === 'SECONDARY' ? secInfo.symbol : symbol;
    const currCode = activeCurrency === 'SECONDARY' ? secInfo.code : 'PRIMARY';

    return `
      <div class="space-y-4">
        <!-- DRAWER LIVE KPI STRIP -->
        <div class="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
          <div class="flex items-center justify-between pb-1 border-b border-slate-200">
            <span class="text-[10px] font-black uppercase text-slate-500">💵 Primary Drawer (${symbol})</span>
            <span class="font-extrabold text-orange-600">Expected: ${formatCurrency(expectedCashPrimary, symbol)}</span>
          </div>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div>
              <div class="text-[9px] text-slate-400 font-bold uppercase">Opening</div>
              <div class="font-extrabold text-slate-800">${formatCurrency(openingFloat, symbol)}</div>
            </div>
            <div>
              <div class="text-[9px] text-slate-400 font-bold uppercase">Net Movements</div>
              <div class="font-extrabold ${shiftManager.getNetMovements('PRIMARY') >= 0 ? 'text-emerald-600' : 'text-red-500'}">
                ${shiftManager.getNetMovements('PRIMARY') >= 0 ? '+' : ''}${formatCurrency(shiftManager.getNetMovements('PRIMARY'), symbol)}
              </div>
            </div>
            <div>
              <div class="text-[9px] text-slate-400 font-bold uppercase">Cash Sales</div>
              <div class="font-extrabold text-slate-800">+${formatCurrency(summary.primaryCashSales ?? summary.cashSales, symbol)}</div>
            </div>
          </div>

          ${secInfo.enabled ? `
            <div class="pt-2 border-t border-slate-200">
              <div class="flex items-center justify-between pb-1 border-b border-slate-200">
                <span class="text-[10px] font-black uppercase text-purple-700">💶 Secondary Drawer (${secInfo.symbol} ${secInfo.code})</span>
                <span class="font-extrabold text-purple-800">Expected: ${formatCurrency(expectedCashSecondary, secInfo.symbol)}</span>
              </div>
              <div class="grid grid-cols-3 gap-2 text-center pt-1">
                <div>
                  <div class="text-[9px] text-slate-400 font-bold uppercase">Opening</div>
                  <div class="font-extrabold text-slate-800">${formatCurrency(openingFloatSecondary, secInfo.symbol)}</div>
                </div>
                <div>
                  <div class="text-[9px] text-slate-400 font-bold uppercase">Net Movements</div>
                  <div class="font-extrabold ${shiftManager.getNetMovements('SECONDARY') >= 0 ? 'text-emerald-600' : 'text-red-500'}">
                    ${shiftManager.getNetMovements('SECONDARY') >= 0 ? '+' : ''}${formatCurrency(shiftManager.getNetMovements('SECONDARY'), secInfo.symbol)}
                  </div>
                </div>
                <div>
                  <div class="text-[9px] text-slate-400 font-bold uppercase">Cash Sales</div>
                  <div class="font-extrabold text-slate-800">+${formatCurrency(summary.secondaryCashSales || 0, secInfo.symbol)}</div>
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- ACTION TAB PILLS -->
        <div class="flex gap-2 p-1 bg-slate-100 rounded-2xl">
          <button id="tab-payout-btn" class="flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${activeTab === 'PAY_OUT' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">
            📤 Pay-Out (Petty Cash)
          </button>
          <button id="tab-payin-btn" class="flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${activeTab === 'PAY_IN' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">
            📥 Pay-In (Add Cash)
          </button>
          <button id="tab-drop-btn" class="flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${activeTab === 'DROP' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">
            🏦 Safe Drop
          </button>
        </div>

        <!-- DRAWER TRAY SELECTOR (IF MULTI-CURRENCY) -->
        ${secInfo.enabled ? `
          <div>
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Target Drawer Tray</div>
            <div class="flex gap-2 p-1 bg-slate-100 rounded-xl">
              <button type="button" id="tab-curr-pri-btn" class="flex-1 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${activeCurrency === 'PRIMARY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}">
                💵 Primary Tray (${symbol})
              </button>
              <button type="button" id="tab-curr-sec-btn" class="flex-1 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${activeCurrency === 'SECONDARY' ? 'bg-white text-purple-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}">
                💶 Secondary Tray (${secInfo.symbol} ${secInfo.code})
              </button>
            </div>
          </div>
        ` : ''}

        <!-- FORM -->
        <form id="drawer-action-form" class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              ${activeTab === 'PAY_OUT' ? 'Amount to Withdraw *' : activeTab === 'PAY_IN' ? 'Amount to Add *' : 'Amount to Transfer to Safe *'}
              <span class="text-slate-400 font-normal">(${currSym})</span>
            </label>
            <div class="flex items-center gap-2">
              <span class="text-lg font-extrabold text-slate-400">${currSym}</span>
              <input 
                id="drawer-amount-input" 
                type="number" 
                step="0.01" 
                min="0.01" 
                placeholder="0.00" 
                required 
                autofocus
                class="flex-1 h-11 px-4 rounded-xl border border-slate-200 text-lg font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Reason / Description *</label>
            <input 
              id="drawer-reason-input" 
              type="text" 
              placeholder="${activeTab === 'PAY_OUT' ? 'e.g. Milk & ice emergency run, Courier cash' : activeTab === 'PAY_IN' ? 'e.g. Added change from safe, float replenishment' : 'e.g. Midday safe drop, excess cash transfer'}" 
              required 
              class="w-full h-11 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          ${activeTab === 'PAY_OUT' ? `
            <div class="flex items-center gap-2 pt-1">
              <input type="checkbox" id="sync-to-expenses-check" checked class="w-4 h-4 rounded text-orange-500 focus:ring-orange-400 cursor-pointer" />
              <label for="sync-to-expenses-check" class="text-xs font-bold text-slate-600 cursor-pointer">
                Also record in Expense Module (Petty Cash Supplies)
              </label>
            </div>
          ` : ''}

          <div class="pt-2 flex gap-2">
            <button 
              type="submit" 
              class="flex-1 h-11 rounded-xl text-white font-extrabold text-xs transition shadow-md cursor-pointer ${
                activeTab === 'PAY_OUT' ? 'bg-red-500 hover:bg-red-600' : activeTab === 'PAY_IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
              }"
            >
              ${activeTab === 'PAY_OUT' ? 'Record Pay-Out & Open Drawer' : activeTab === 'PAY_IN' ? 'Record Pay-In' : 'Record Safe Drop'}
            </button>
            <button 
              type="button" 
              id="quick-kick-drawer-btn" 
              class="h-11 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-extrabold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Pop open cash drawer without recording movement"
            >
              <span>⚡ Open Drawer</span>
            </button>
          </div>
        </form>

        <!-- RECENT SHIFT MOVEMENTS -->
        ${recentMovements.length > 0 ? `
          <div class="pt-3 border-t border-slate-100">
            <div class="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">Recent Shift Cash Movements</div>
            <div class="space-y-1.5 max-h-36 overflow-y-auto">
              ${recentMovements.map(m => {
                const isSec = m.currency === 'SECONDARY';
                const mSym = isSec ? secInfo.symbol : symbol;
                const mLabel = isSec ? secInfo.code : 'PRI';
                return `
                  <div class="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div>
                      <div class="font-extrabold text-slate-800 flex items-center gap-1.5">
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${m.type === 'PAY_OUT' ? 'bg-red-100 text-red-700' : m.type === 'PAY_IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}">${m.type}</span>
                        ${secInfo.enabled ? `<span class="px-1 py-0.2 rounded text-[9px] font-extrabold ${isSec ? 'bg-purple-100 text-purple-700' : 'bg-slate-200 text-slate-600'}">${mLabel}</span>` : ''}
                        <span>${m.reason}</span>
                      </div>
                      <div class="text-[10px] text-slate-400 mt-0.5">${m.cashierName} • ${formatDate(m.timestamp)}</div>
                    </div>
                    <div class="font-extrabold ${m.type === 'PAY_OUT' || m.type === 'DROP' ? 'text-red-500' : 'text-emerald-600'}">
                      ${m.type === 'PAY_IN' ? '+' : '-'}${formatCurrency(m.amount, mSym)}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  };

  const openOrUpdateModal = () => {
    openBoliModal({
      id: 'drawer-actions-modal',
      title: '💵 Register Drawer Actions',
      content: renderContent(),
      size: 'md'
    });
    wireListeners();
  };

  const wireListeners = () => {
    document.getElementById('tab-payout-btn')?.addEventListener('click', () => {
      activeTab = 'PAY_OUT';
      openOrUpdateModal();
    });

    document.getElementById('tab-payin-btn')?.addEventListener('click', () => {
      activeTab = 'PAY_IN';
      openOrUpdateModal();
    });

    document.getElementById('tab-drop-btn')?.addEventListener('click', () => {
      activeTab = 'DROP';
      openOrUpdateModal();
    });

    document.getElementById('tab-curr-pri-btn')?.addEventListener('click', () => {
      activeCurrency = 'PRIMARY';
      openOrUpdateModal();
    });

    document.getElementById('tab-curr-sec-btn')?.addEventListener('click', () => {
      activeCurrency = 'SECONDARY';
      openOrUpdateModal();
    });

    document.getElementById('quick-kick-drawer-btn')?.addEventListener('click', async () => {
      await thermalHardware.kickDrawer();
    });

    document.getElementById('drawer-action-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = parseFloat(document.getElementById('drawer-amount-input')?.value) || 0;
      const reason = document.getElementById('drawer-reason-input')?.value?.trim();
      const syncExpense = document.getElementById('sync-to-expenses-check')?.checked;

      if (amount <= 0 || !reason) {
        toast.error('Please enter a valid amount and reason.');
        return;
      }

      try {
        const movement = shiftManager.recordCashMovement({
          type: activeTab,
          amount,
          currency: activeCurrency,
          reason,
          cashierName: shift.cashierName
        });

        // If Pay-Out and user opted to link expense, record into Expense module
        if (activeTab === 'PAY_OUT' && syncExpense) {
          try {
            await store.addExpense({
              title: `Petty Cash (${activeCurrency === 'SECONDARY' ? secInfo.code : 'Cash'}): ${reason}`,
              category: 'SUPPLIES',
              amount: activeCurrency === 'SECONDARY' ? store.convertToPrimary(amount) : amount,
              paymentMethod: 'CASH',
              reference: movement.id,
              notes: `Drawer petty cash pay-out during shift ${shift.id} (${amount} ${activeCurrency === 'SECONDARY' ? secInfo.code : symbol})`
            });
          } catch (err) {
            console.warn('[Drawer] Could not create linked expense:', err);
          }
        }

        // Trigger hardware kick pulse for pay-outs
        if (activeTab === 'PAY_OUT') {
          thermalHardware.kickDrawer();
        }

        closeBoliModal();
        const mSym = activeCurrency === 'SECONDARY' ? secInfo.symbol : symbol;
        toast.success(`${activeTab === 'PAY_OUT' ? 'Pay-Out' : activeTab === 'PAY_IN' ? 'Pay-In' : 'Safe Drop'} of ${formatCurrency(amount, mSym)} recorded`);
      } catch (err) {
        toast.error(err.message || 'Failed to record drawer action.');
      }
    });
  };

  openOrUpdateModal();
}
