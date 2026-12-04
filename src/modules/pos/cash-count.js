// BoliFlow POS — Multi-Currency Cash Count Module
// Supports single and dual-currency denomination counting (Primary USD + Secondary EUR/MVR)
// Used in opening float modal, mid-shift drawer movements, and daily closing Z-reports.

import { formatCurrency } from '../../../js/utils/formatters.js';
import { DEFAULT_SECONDARY_DENOMINATIONS } from '../../../js/sampleData.js';

export const DEFAULT_DENOMINATIONS = [
  { id: 'denom-100', label: '100', value: 100, type: 'Note', enabled: true },
  { id: 'denom-50', label: '50', value: 50, type: 'Note', enabled: true },
  { id: 'denom-20', label: '20', value: 20, type: 'Note', enabled: true },
  { id: 'denom-10', label: '10', value: 10, type: 'Note', enabled: true },
  { id: 'denom-5', label: '5', value: 5, type: 'Note', enabled: true },
  { id: 'denom-2', label: '2', value: 2, type: 'Note', enabled: true },
  { id: 'denom-1', label: '1', value: 1, type: 'Note', enabled: true },
  { id: 'denom-050', label: '0.50', value: 0.5, type: 'Coin', enabled: true },
  { id: 'denom-025', label: '0.25', value: 0.25, type: 'Coin', enabled: true },
  { id: 'denom-010', label: '0.10', value: 0.10, type: 'Coin', enabled: true },
  { id: 'denom-005', label: '0.05', value: 0.05, type: 'Coin', enabled: true },
  { id: 'denom-001', label: '0.01', value: 0.01, type: 'Coin', enabled: true },
];

export function getDenominations(settings) {
  const list = settings?.denominations;
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_DENOMINATIONS;
}

export function getSecondaryDenominations(settings) {
  const list = settings?.secondaryDenominations;
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_SECONDARY_DENOMINATIONS;
}

/**
 * Renders the denomination counting grid with optional multi-currency tabs.
 */
export function BoliCashCount({
  denominations = [],
  secondaryDenominations = [],
  symbol = '$',
  secondarySymbol = '€',
  secondaryCode = 'EUR',
  secondaryEnabled = false,
  exchangeRate = 1.08
} = {}) {
  const primDenoms = denominations.length > 0 ? denominations : DEFAULT_DENOMINATIONS;
  const secDenoms = secondaryDenominations.length > 0 ? secondaryDenominations : DEFAULT_SECONDARY_DENOMINATIONS;

  const renderDenomRows = (list, currSymbol, prefix = 'pri') => list.map((den, i) => `
    <div class="cash-denom-row flex items-center gap-3 py-2 ${i > 0 ? 'border-t border-slate-100' : ''}" data-denom-currency="${prefix}">
      <div class="flex-1 min-w-0">
        <div class="text-xs font-extrabold text-slate-900 truncate">${den.label || den.value}</div>
        <div class="text-[11px] text-slate-400">${den.type ? `${den.type} · ` : ''}${formatCurrency(den.value, currSymbol)}</div>
      </div>
      <input
        type="number"
        min="0"
        step="1"
        inputmode="numeric"
        value="0"
        data-cash-denom-value="${den.value}"
        data-cash-currency="${prefix}"
        class="cash-denom-input w-20 h-9 rounded-xl border border-slate-200 bg-white text-center text-sm font-bold text-slate-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none transition"
        aria-label="Count of ${den.label || den.value}"
      />
      <div class="w-20 text-right text-xs font-bold text-slate-600" data-cash-line-total>0</div>
    </div>
  `).join('');

  if (!secondaryEnabled) {
    // Single primary currency drawer
    return `
      <div class="rounded-2xl border border-slate-200 bg-white p-3">
        <div class="grid grid-cols-[1fr_auto_auto] gap-3 px-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>Denomination</span>
          <span class="text-center">Qty</span>
          <span class="text-right w-20">Amount</span>
        </div>
        ${renderDenomRows(primDenoms, symbol, 'pri')}
        <div class="flex items-center justify-between border-t border-slate-200 mt-2 pt-3">
          <span class="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Counted Total</span>
          <span class="text-lg font-extrabold text-emerald-700" data-cash-count-total>${formatCurrency(0, symbol)}</span>
        </div>
      </div>
    `;
  }

  // Dual-currency cash drawer tabs
  return `
    <div class="rounded-2xl border border-slate-200 bg-white p-3 space-y-3">
      <!-- Currency Tab Switcher -->
      <div class="flex gap-1.5 p-1 bg-slate-100 rounded-xl">
        <button
          type="button"
          id="cash-tab-pri-btn"
          class="flex-1 py-1.5 rounded-lg text-xs font-black transition cursor-pointer bg-white text-slate-900 shadow-xs flex items-center justify-center gap-1.5"
        >
          <span>💵 Primary Drawer</span>
          <span class="text-[10px] text-slate-500 font-bold">(${symbol})</span>
        </button>
        <button
          type="button"
          id="cash-tab-sec-btn"
          class="flex-1 py-1.5 rounded-lg text-xs font-black transition cursor-pointer text-slate-500 hover:text-slate-900 flex items-center justify-center gap-1.5"
        >
          <span>💶 Secondary Drawer</span>
          <span class="text-[10px] text-slate-500 font-bold">(${secondarySymbol} ${secondaryCode})</span>
        </button>
      </div>

      <!-- Primary Grid -->
      <div id="cash-pri-grid-wrap">
        <div class="grid grid-cols-[1fr_auto_auto] gap-3 px-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>${symbol} Denomination</span>
          <span class="text-center">Qty</span>
          <span class="text-right w-20">Amount</span>
        </div>
        ${renderDenomRows(primDenoms, symbol, 'pri')}
      </div>

      <!-- Secondary Grid -->
      <div id="cash-sec-grid-wrap" class="hidden">
        <div class="grid grid-cols-[1fr_auto_auto] gap-3 px-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>${secondaryCode} Denomination</span>
          <span class="text-center">Qty</span>
          <span class="text-right w-20">Amount</span>
        </div>
        ${renderDenomRows(secDenoms, secondarySymbol, 'sec')}
      </div>

      <!-- Dual Drawer Summary Footer -->
      <div class="border-t border-slate-200 pt-2.5 space-y-1.5 bg-slate-50/80 -mx-3 -mb-3 p-3 rounded-b-2xl">
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-slate-600">Primary Counted (${symbol}):</span>
          <span class="font-extrabold text-slate-900" data-cash-primary-total>${formatCurrency(0, symbol)}</span>
        </div>
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-slate-600">Secondary Counted (${secondaryCode}):</span>
          <span class="font-extrabold text-purple-800" data-cash-secondary-total>${formatCurrency(0, secondarySymbol)}</span>
        </div>
        <div class="flex items-center justify-between text-xs font-black border-t border-slate-200 pt-1.5 text-slate-900">
          <span>Combined Converted Total (${symbol}):</span>
          <span class="text-base text-emerald-700 font-extrabold" data-cash-count-total data-cash-converted-total>${formatCurrency(0, symbol)}</span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Binds the denomination count inputs and recomputes totals live.
 * Supports both single currency and dual currency drawers.
 */
export function attachCashCount(scope, {
  symbol = '$',
  secondarySymbol = '€',
  secondaryRate = 1.08,
  onTotal = null
} = {}) {
  if (!scope) return () => ({ primaryTotal: 0, secondaryTotal: 0, total: 0 });

  const priInputs = [...scope.querySelectorAll('[data-cash-currency="pri"]')];
  const secInputs = [...scope.querySelectorAll('[data-cash-currency="sec"]')];
  // Fallback for inputs without currency attribute
  const allInputs = [...scope.querySelectorAll('[data-cash-denom-value]')];

  const priTotalEl = scope.querySelector('[data-cash-primary-total]');
  const secTotalEl = scope.querySelector('[data-cash-secondary-total]');
  const grandTotalEl = scope.querySelector('[data-cash-count-total]');

  // Tab switching
  const priTabBtn = scope.querySelector('#cash-tab-pri-btn');
  const secTabBtn = scope.querySelector('#cash-tab-sec-btn');
  const priWrap = scope.querySelector('#cash-pri-grid-wrap');
  const secWrap = scope.querySelector('#cash-sec-grid-wrap');

  if (priTabBtn && secTabBtn) {
    priTabBtn.addEventListener('click', () => {
      priTabBtn.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      priTabBtn.classList.remove('text-slate-500');
      secTabBtn.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      secTabBtn.classList.add('text-slate-500');
      priWrap?.classList.remove('hidden');
      secWrap?.classList.add('hidden');
    });

    secTabBtn.addEventListener('click', () => {
      secTabBtn.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      secTabBtn.classList.remove('text-slate-500');
      priTabBtn.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      priTabBtn.classList.add('text-slate-500');
      secWrap?.classList.remove('hidden');
      priWrap?.classList.add('hidden');
    });
  }

  const recompute = () => {
    let primaryTotal = 0;
    let secondaryTotal = 0;

    if (priInputs.length > 0 || secInputs.length > 0) {
      priInputs.forEach(inp => {
        const val = parseFloat(inp.getAttribute('data-cash-denom-value')) || 0;
        const qty = parseFloat(inp.value) || 0;
        primaryTotal += val * qty;
        const line = inp.closest('.cash-denom-row')?.querySelector('[data-cash-line-total]');
        if (line) line.textContent = formatCurrency(Math.round(val * qty * 100) / 100, symbol);
      });

      secInputs.forEach(inp => {
        const val = parseFloat(inp.getAttribute('data-cash-denom-value')) || 0;
        const qty = parseFloat(inp.value) || 0;
        secondaryTotal += val * qty;
        const line = inp.closest('.cash-denom-row')?.querySelector('[data-cash-line-total]');
        if (line) line.textContent = formatCurrency(Math.round(val * qty * 100) / 100, secondarySymbol);
      });
    } else {
      // Legacy single currency
      allInputs.forEach(inp => {
        const val = parseFloat(inp.getAttribute('data-cash-denom-value')) || 0;
        const qty = parseFloat(inp.value) || 0;
        primaryTotal += val * qty;
        const line = inp.closest('.cash-denom-row')?.querySelector('[data-cash-line-total]');
        if (line) line.textContent = formatCurrency(Math.round(val * qty * 100) / 100, symbol);
      });
    }

    const priRounded = Math.round(primaryTotal * 100) / 100;
    const secRounded = Math.round(secondaryTotal * 100) / 100;
    const rate = Number(secondaryRate) || 1.08;
    const secInPrimary = Math.round((secRounded * rate) * 100) / 100;
    const netCombined = Math.round((priRounded + secInPrimary) * 100) / 100;

    if (priTotalEl) priTotalEl.textContent = formatCurrency(priRounded, symbol);
    if (secTotalEl) secTotalEl.textContent = formatCurrency(secRounded, secondarySymbol);
    if (grandTotalEl) {
      grandTotalEl.textContent = secInputs.length > 0
        ? formatCurrency(netCombined, symbol)
        : formatCurrency(priRounded, symbol);
    }

    const result = {
      primaryTotal: priRounded,
      secondaryTotal: secRounded,
      netEquivalent: netCombined,
      total: secInputs.length > 0 ? netCombined : priRounded
    };

    if (typeof onTotal === 'function') {
      onTotal(result);
    }

    return result;
  };

  allInputs.forEach(inp => inp.addEventListener('input', recompute));
  recompute();
  return recompute;
}