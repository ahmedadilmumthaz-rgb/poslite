// BoliFlow POS — Customers (Credits / Accounts) Page
// Customer CRUD, credit accounts, order & payment history per customer.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { downloadCSV, isoDate, inDateRange } from '../utils/export.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { BoliInput, BoliSelect, BoliTextarea } from '../../src/ui/input.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { toast } from '../toast.js';

let customerFilter = { q: '', group: 'all' };
let currentTab = 'CUSTOMERS'; // 'CUSTOMERS' | 'GIFTCARDS'
let giftCardFilter = { q: '', status: 'all' };

function initials(name = '?') {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}

function avatarColor(name = '') {
  const palette = ['bg-orange-100 text-orange-600', 'bg-blue-100 text-blue-600', 'bg-emerald-100 text-emerald-600', 'bg-purple-100 text-purple-600', 'bg-pink-100 text-pink-600', 'bg-cyan-100 text-cyan-600'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

function getBalanceBadge(customer) {
  const symbol = store.settings.currencySymbol || '$';
  const balance = store.getCustomerBalance(customer.id);
  const limit = store.getCustomerLimit(customer);
  if (balance <= 0) return BoliBadge({ label: 'No Balance', variant: 'secondary' });
  if (balance > limit) return BoliBadge({ label: `Over Limit • ${formatCurrency(balance, symbol)}`, variant: 'danger' });
  return BoliBadge({ label: `${formatCurrency(balance, symbol)} Owing`, variant: 'warning' });
}

function getBalanceColor(customer) {
  const balance = store.getCustomerBalance(customer.id);
  const limit = store.getCustomerLimit(customer);
  if (balance <= 0) return 'text-emerald-600';
  if (balance > limit) return 'text-red-600';
  return 'text-amber-600';
}

function getLoyaltyTierProgress(customer) {
  const tier = store.getCustomerLoyaltyTier(customer);
  const lifetime = Math.max(0, Number(customer?.lifetimePoints) || Number(customer?.loyaltyPts) || 0);
  let nextMilestone = null;
  let target = 0;
  let prevTarget = 0;

  if (tier.id === 'BRONZE') {
    nextMilestone = 'Silver';
    prevTarget = 0;
    target = 500;
  } else if (tier.id === 'SILVER') {
    nextMilestone = 'Gold';
    prevTarget = 500;
    target = 1500;
  } else if (tier.id === 'GOLD') {
    nextMilestone = 'Platinum';
    prevTarget = 1500;
    target = 3000;
  } else {
    nextMilestone = 'Top Tier';
    prevTarget = 3000;
    target = 3000;
  }

  const ptsToNext = Math.max(0, target - lifetime);
  const percent = target > prevTarget 
    ? Math.min(100, Math.round(((lifetime - prevTarget) / (target - prevTarget)) * 100))
    : 100;

  return { tier, lifetime, nextMilestone, ptsToNext, percent };
}

export function renderCustomersComponent(container) {
  const customers = store.customers || [];
  const symbol = store.settings.currencySymbol || '$';

  const q = (customerFilter.q || '').trim().toLowerCase();
  const filtered = customers.filter(c => {
    if (q && `${c.name} ${c.phone || ''} ${c.email || ''} ${c.address || ''}`.toLowerCase().includes(q) === false) return false;
    if (customerFilter.group === 'owing') {
      if (store.getCustomerBalance(c.id) <= 0) return false;
    } else if (customerFilter.group === 'overlimit') {
      if (store.getCustomerBalance(c.id) <= store.getCustomerLimit(c)) return false;
    } else if (customerFilter.group === 'hascredit') {
      if (!c.creditLimit) return false;
    }
    return true;
  });

  const totalOutstanding = customers.reduce((sum, c) => {
    const b = store.getCustomerBalance(c.id);
    return sum + (b > 0 ? b : 0);
  }, 0);
  const overLimitCount = customers.filter(c => store.getCustomerBalance(c.id) > store.getCustomerLimit(c)).length;

  const columns = [
    { key: 'customer', label: 'Customer' },
    { key: 'contact', label: 'Contact' },
    { key: 'loyalty', label: 'Loyalty Points', align: 'center' },
    { key: 'credit', label: 'Credit Limit', align: 'right' },
    { key: 'balance', label: 'Balance', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions', align: 'right' }
  ];

  const renderRow = (customer) => {
    const balance = store.getCustomerBalance(customer.id);
    const limit = store.getCustomerLimit(customer);
    const hasTx = store.customerHasTransactions(customer.id);
    const progress = getLoyaltyTierProgress(customer);
    return BoliTableRow({
      cells: [
        { html: `
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl ${avatarColor(customer.name)} flex items-center justify-center font-black text-sm shrink-0">${initials(customer.name)}</div>
            <div class="min-w-0">
              <div class="font-extrabold text-slate-900 text-sm truncate">${customer.name}</div>
              <div class="text-[10px] text-slate-400">${customer.id}</div>
            </div>
          </div>
        ` },
        { html: `
          <div class="text-xs text-slate-600 space-y-0.5">
            ${customer.phone ? `<div class="font-semibold">📞 ${customer.phone}</div>` : ''}
            ${customer.email ? `<div class="font-semibold truncate max-w-[160px]">✉️ ${customer.email}</div>` : ''}
            ${customer.address ? `<div class="text-slate-400 truncate max-w-[160px]">${customer.address}</div>` : '<div class="text-slate-400 italic">—</div>'}
          </div>
        ` },
        { align: 'center', html: `
          <div class="flex flex-col items-center gap-1 min-w-[130px]">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${progress.tier.color}">
              ${progress.tier.badge} <span class="text-[9px] opacity-75">(${progress.tier.multiplier}x)</span>
            </span>
            <div class="text-xs font-black text-slate-800">${customer.loyaltyPts || 0} pts</div>
            <div class="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden border border-slate-200">
              <div class="bg-gradient-to-r from-amber-500 to-orange-500 h-1.5 rounded-full" style="width: ${progress.percent}%"></div>
            </div>
            <div class="text-[9px] text-slate-400 font-semibold">
              ${progress.ptsToNext > 0 ? `${progress.ptsToNext} pts to ${progress.nextMilestone}` : 'Top Tier Maxed'}
            </div>
          </div>
        ` },
        { align: 'right', html: `<span class="font-bold text-sm text-slate-700">${customer.creditLimit != null ? formatCurrency(customer.creditLimit, symbol) : formatCurrency(limit, symbol)}<span class="text-[10px] text-slate-400 font-semibold"> ${customer.creditLimit != null ? '' : '(global)'}</span></span>` },
        { align: 'right', html: `<span class="font-black text-base ${getBalanceColor(customer)}">${formatCurrency(balance, symbol)}</span>` },
        { html: getBalanceBadge(customer) },
        { align: 'right', html: `
          <div class="flex items-center gap-2 justify-end">
            <button data-view-customer="${customer.id}" class="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-200 transition inline-flex items-center gap-1.5">👁️ View</button>
            <button data-edit-customer="${customer.id}" class="px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold text-xs transition inline-flex items-center gap-1.5 border border-orange-200">✏️ Edit</button>
            ${!hasTx ? `<button data-delete-customer="${customer.id}" class="px-3.5 py-2 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 border border-red-200 transition inline-flex items-center gap-1.5">🗑️</button>` : ''}
          </div>
        ` }
      ]
    });
  };

  const selectClass = 'h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:border-orange-500 focus:outline-none cursor-pointer';
  const giftCards = store.giftCards || [];

  const navTabsHtml = `
    <div class="flex items-center gap-2 mb-6 border-b border-slate-200/80 pb-3">
      <button
        id="tab-customers-btn"
        type="button"
        class="px-5 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentTab === 'CUSTOMERS'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
        }"
      >
        <span>👥 Customer Accounts & Credit</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] ${currentTab === 'CUSTOMERS' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-700 font-bold'}">${customers.length}</span>
      </button>
      <button
        id="tab-giftcards-btn"
        type="button"
        class="px-5 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
          currentTab === 'GIFTCARDS'
            ? 'bg-orange-600 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
        }"
      >
        <span>🎁 Gift Cards & Stored-Value Engine</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] ${currentTab === 'GIFTCARDS' ? 'bg-orange-700 text-white' : 'bg-orange-100 text-orange-700 font-bold'}">${giftCards.length}</span>
      </button>
    </div>
  `;

  if (currentTab === 'GIFTCARDS') {
    const activeCards = giftCards.filter(c => c.status === 'ACTIVE');
    const totalLiability = activeCards.reduce((sum, c) => sum + (Number(c.currentBalance) || 0), 0);
    const totalInitial = giftCards.reduce((sum, c) => sum + (Number(c.initialBalance) || 0), 0);
    const totalRedeemed = Math.max(0, Math.round((totalInitial - totalLiability) * 100) / 100);

    const gq = (giftCardFilter.q || '').trim().toLowerCase();
    const filteredCards = giftCards.filter(c => {
      if (gq && `${c.cardNumber || ''} ${c.recipientName || ''} ${c.recipientEmail || ''}`.toLowerCase().includes(gq) === false) return false;
      if (giftCardFilter.status !== 'all' && c.status !== giftCardFilter.status) return false;
      return true;
    });

    const gcColumns = [
      { key: 'cardNumber', label: 'Card Number' },
      { key: 'recipient', label: 'Recipient' },
      { key: 'currentBalance', label: 'Current Balance', align: 'right' },
      { key: 'initialBalance', label: 'Initial Value', align: 'right' },
      { key: 'status', label: 'Status' },
      { key: 'expiry', label: 'Expiry' },
      { key: 'actions', label: 'Actions', align: 'right' }
    ];

    const renderGcRow = (c) => {
      const isDepleted = c.status === 'DEPLETED';
      const isSuspended = c.status === 'SUSPENDED';
      const statusBadge = isSuspended
        ? BoliBadge({ label: 'SUSPENDED', variant: 'danger' })
        : isDepleted
          ? BoliBadge({ label: 'DEPLETED', variant: 'secondary' })
          : BoliBadge({ label: 'ACTIVE', variant: 'success' });

      return BoliTableRow({
        cells: [
          { html: `
            <div class="flex items-center gap-2">
              <span class="font-mono font-black text-sm text-slate-900 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">${c.cardNumber}</span>
              <button data-copy-gc="${c.cardNumber}" type="button" class="text-xs text-slate-400 hover:text-slate-700 transition cursor-pointer" title="Copy Card #">📋</button>
            </div>
          ` },
          { html: `
            <div class="text-xs">
              <div class="font-extrabold text-slate-900">${c.recipientName || '<span class="text-slate-400 italic">Unassigned</span>'}</div>
              ${c.recipientEmail ? `<div class="text-[11px] text-slate-500">${c.recipientEmail}</div>` : ''}
            </div>
          ` },
          { align: 'right', html: `
            <span class="font-black text-base ${c.currentBalance > 0 ? 'text-emerald-600' : 'text-slate-400'}">
              ${formatCurrency(c.currentBalance, symbol)}
            </span>
          ` },
          { align: 'right', html: `
            <span class="font-bold text-xs text-slate-500">
              ${formatCurrency(c.initialBalance, symbol)}
            </span>
          ` },
          { html: statusBadge },
          { html: `
            <div class="text-xs text-slate-500 font-medium">
              ${c.expiryDate ? new Date(c.expiryDate).toLocaleDateString() : 'Never'}
            </div>
          ` },
          { align: 'right', html: `
            <div class="flex items-center gap-1.5 justify-end">
              <button data-reload-gc="${c.id}" type="button" class="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-bold text-xs transition border border-orange-200 cursor-pointer">
                💳 Reload
              </button>
              <button data-history-gc="${c.id}" type="button" class="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-200 transition cursor-pointer">
                📜 History
              </button>
              ${c.status !== 'SUSPENDED' ? `
                <button data-void-gc="${c.id}" type="button" class="px-2.5 py-1.5 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 border border-red-200 transition cursor-pointer" title="Suspend Card">
                  🚫
                </button>
              ` : ''}
            </div>
          ` }
        ]
      });
    };

    container.innerHTML = `
      <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
        ${navTabsHtml}

        <div class="flex items-center justify-between mb-5">
          <div>
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Gift Cards & Stored Value</h1>
            <p class="text-slate-400 text-sm mt-0.5">Issue digital vouchers, track liability balances & process instant redemptions</p>
          </div>
          <div class="flex items-center gap-3">
            <button id="issue-giftcard-btn" type="button" class="h-11 px-5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/30 transition inline-flex items-center gap-2 active:scale-[0.98] cursor-pointer">
              + Issue Gift Card
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div class="bg-white rounded-2xl border border-slate-200 p-5">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Active Cards</div>
            <div class="flex items-end justify-between">
              <div class="text-2xl font-black text-slate-900">${activeCards.length}</div>
              <div class="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-lg">🎁</div>
            </div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Outstanding Liability</div>
            <div class="flex items-end justify-between">
              <div class="text-2xl font-black text-orange-500">${formatCurrency(totalLiability, symbol)}</div>
              <div class="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-lg">🧾</div>
            </div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Total Redeemed</div>
            <div class="flex items-end justify-between">
              <div class="text-2xl font-black text-emerald-600">${formatCurrency(totalRedeemed, symbol)}</div>
              <div class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-lg">✨</div>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-3 mb-5 flex flex-wrap items-center gap-3">
          <div class="relative flex-1 min-w-[200px]">
            <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
            <input id="giftcards-search-input" type="text" value="${giftCardFilter.q || ''}" placeholder="Search card number, recipient name, email..." class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:outline-none" />
          </div>
          <select id="giftcards-status-filter" class="${selectClass}">
            <option value="all" ${giftCardFilter.status === 'all' ? 'selected' : ''}>All Statuses</option>
            <option value="ACTIVE" ${giftCardFilter.status === 'ACTIVE' ? 'selected' : ''}>Active Cards</option>
            <option value="DEPLETED" ${giftCardFilter.status === 'DEPLETED' ? 'selected' : ''}>Depleted</option>
            <option value="SUSPENDED" ${giftCardFilter.status === 'SUSPENDED' ? 'selected' : ''}>Suspended</option>
          </select>
          <span class="text-[11px] font-bold text-slate-400 shrink-0">${filteredCards.length} of ${giftCards.length} gift cards</span>
        </div>

        ${BoliTable({
          id: 'giftcards-table',
          columns: gcColumns,
          rows: filteredCards,
          renderRow: renderGcRow,
          emptyMessage: 'No gift cards match your filter. Tap "+ Issue Gift Card" to create your first stored-value voucher.',
          emptyIcon: '🎁'
        })}
      </div>
    `;

    document.getElementById('tab-customers-btn')?.addEventListener('click', () => {
      currentTab = 'CUSTOMERS';
      renderCustomersComponent(container);
    });
    document.getElementById('tab-giftcards-btn')?.addEventListener('click', () => {
      currentTab = 'GIFTCARDS';
      renderCustomersComponent(container);
    });

    document.getElementById('issue-giftcard-btn')?.addEventListener('click', () => {
      openIssueGiftCardModal(container);
    });

    const gcSearchInput = document.getElementById('giftcards-search-input');
    if (gcSearchInput) {
      let t;
      gcSearchInput.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const pos = gcSearchInput.selectionStart;
          giftCardFilter = { ...giftCardFilter, q: gcSearchInput.value };
          renderCustomersComponent(container);
          const ref = document.getElementById('giftcards-search-input');
          if (ref) { ref.focus(); ref.setSelectionRange(pos, pos); }
        }, 200);
      });
    }

    document.getElementById('giftcards-status-filter')?.addEventListener('change', (e) => {
      giftCardFilter = { ...giftCardFilter, status: e.target.value };
      renderCustomersComponent(container);
    });

    container.querySelectorAll('[data-copy-gc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-copy-gc');
        navigator.clipboard?.writeText(num);
        toast.success(`Copied ${num}`);
      });
    });

    container.querySelectorAll('[data-reload-gc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-reload-gc');
        const c = (store.giftCards || []).find(x => x.id === id);
        if (c) openReloadGiftCardModal(c, container);
      });
    });

    container.querySelectorAll('[data-history-gc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-history-gc');
        const c = (store.giftCards || []).find(x => x.id === id);
        if (c) openGiftCardHistoryModal(c);
      });
    });

    container.querySelectorAll('[data-void-gc]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-void-gc');
        const c = (store.giftCards || []).find(x => x.id === id);
        if (!c || !confirm(`Suspend gift card ${c.cardNumber}? Balance will be frozen.`)) return;
        await store.voidGiftCard(c.id);
        toast.info(`Card ${c.cardNumber} suspended`);
        renderCustomersComponent(container);
      });
    });

    return;
  }

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      ${navTabsHtml}

      <div class="flex items-center justify-between mb-5">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Customers</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage customer accounts, credit limits & payment history</p>
        </div>
        <div class="flex items-center gap-3">
          <button id="export-customers-btn" class="h-11 px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-extrabold text-sm transition inline-flex items-center gap-2 cursor-pointer">
            ⬇️ Export
          </button>
          <button id="add-customer-btn" class="h-11 px-5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/30 transition inline-flex items-center gap-2 active:scale-[0.98] cursor-pointer">
            + Add Customer
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        ${[
          { label: 'Total Customers', value: String(customers.length), icon: '👥', color: 'text-slate-900' },
          { label: 'Outstanding Balance', value: formatCurrency(totalOutstanding, symbol), icon: '🧾', color: 'text-orange-500' },
          { label: 'Over Credit Limit', value: String(overLimitCount), icon: '⚠️', color: overLimitCount > 0 ? 'text-red-600' : 'text-emerald-600' }
        ].map(s => `
          <div class="bg-white rounded-2xl border border-slate-200 p-5">
            <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">${s.label}</div>
            <div class="flex items-end justify-between">
              <div class="text-2xl font-black ${s.color}">${s.value}</div>
              <div class="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-lg">${s.icon}</div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-3 mb-5 flex flex-wrap items-center gap-3">
        <div class="relative flex-1 min-w-[200px]">
          <span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
          <input id="customers-search-input" type="text" value="${customerFilter.q || ''}" placeholder="Search name, phone, email, address" class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:border-orange-500 focus:outline-none" />
        </div>
        <select id="customers-group-filter" class="${selectClass}">
          <option value="all" ${customerFilter.group === 'all' ? 'selected' : ''}>All Customers</option>
          <option value="owing" ${customerFilter.group === 'owing' ? 'selected' : ''}>🧾 Has Outstanding Balance</option>
          <option value="overlimit" ${customerFilter.group === 'overlimit' ? 'selected' : ''}>⚠️ Over Credit Limit</option>
          <option value="hascredit" ${customerFilter.group === 'hascredit' ? 'selected' : ''}>💳 Has Individual Limit</option>
        </select>
        <span class="text-[11px] font-bold text-slate-400 shrink-0">${filtered.length} of ${customers.length} customers</span>
      </div>

      ${BoliTable({
        id: 'customers-table',
        columns,
        rows: filtered,
        renderRow,
        emptyMessage: 'No customers match. Add your first customer to start tracking credit accounts.',
        emptyIcon: '👥'
      })}
    </div>
  `;

  document.getElementById('tab-customers-btn')?.addEventListener('click', () => {
    currentTab = 'CUSTOMERS';
    renderCustomersComponent(container);
  });
  document.getElementById('tab-giftcards-btn')?.addEventListener('click', () => {
    currentTab = 'GIFTCARDS';
    renderCustomersComponent(container);
  });

  document.getElementById('add-customer-btn')?.addEventListener('click', () => openCustomerFormModal(null, container));
  document.getElementById('export-customers-btn')?.addEventListener('click', () => openExportModal(container));
  container.querySelectorAll('[data-edit-customer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = store.customers.find(x => x.id === btn.getAttribute('data-edit-customer'));
      if (c) openCustomerFormModal(c, container);
    });
  });
  container.querySelectorAll('[data-view-customer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = store.customers.find(x => x.id === btn.getAttribute('data-view-customer'));
      if (c) openCustomerDetailModal(c, container);
    });
  });
  container.querySelectorAll('[data-delete-customer]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const c = store.customers.find(x => x.id === btn.getAttribute('data-delete-customer'));
      if (!c || !confirm(`Delete customer "${c.name}"? This cannot be undone.`)) return;
      const ok = await store.deleteCustomer(c.id);
      if (ok) toast.success('Customer deleted');
      else toast.error('Cannot delete: customer has order or payment history.');
    });
  });

  const searchInput = document.getElementById('customers-search-input');
  if (searchInput) {
    let t;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => {
        const pos = searchInput.selectionStart;
        customerFilter = { ...customerFilter, q: searchInput.value };
        renderCustomersComponent(container);
        const ref = document.getElementById('customers-search-input');
        if (ref) { ref.focus(); ref.setSelectionRange(pos, pos); }
      }, 200);
    });
  }
  document.getElementById('customers-group-filter')?.addEventListener('change', (e) => {
    customerFilter = { ...customerFilter, group: e.target.value };
    renderCustomersComponent(container);
  });
}

// ── Gift Cards Modals ─────────────────────────────────

function openIssueGiftCardModal(container) {
  const symbol = store.settings.currencySymbol || '$';
  const autoCode = `GC-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;

  const content = `
    <form id="issue-gc-form" class="space-y-4 text-left">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Card Number / Code <span class="text-red-500">*</span></label>
        <div class="flex items-center gap-2">
          <input
            id="gc-input-number"
            type="text"
            required
            value="${autoCode}"
            class="flex-1 font-mono font-black px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none uppercase"
          />
          <button
            type="button"
            id="gc-regen-code-btn"
            class="px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer"
            title="Generate Random Number"
          >
            🎲 Auto
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Initial Balance (${symbol}) <span class="text-red-500">*</span></label>
          <input
            id="gc-input-balance"
            type="number"
            step="0.01"
            min="1"
            value="50.00"
            required
            class="w-full px-3 py-2 text-sm font-black border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Expiration Date</label>
          <input
            id="gc-input-expiry"
            type="date"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Recipient Name</label>
          <input
            id="gc-input-name"
            type="text"
            placeholder="e.g. Jane Doe"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Recipient Email</label>
          <input
            id="gc-input-email"
            type="email"
            placeholder="jane@example.com"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Issuance Notes / Occasion</label>
        <textarea
          id="gc-input-notes"
          rows="2"
          placeholder="e.g. Birthday gift, promotional giveaway, corporate reward"
          class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
        ></textarea>
      </div>
    </form>
  `;

  const footer = `
    <div class="flex items-center justify-end gap-2 w-full">
      <button id="cancel-gc-btn" type="button" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer">
        Cancel
      </button>
      <button
        id="submit-gc-btn"
        type="button"
        class="px-5 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white shadow-md shadow-orange-500/20 transition cursor-pointer"
      >
        Issue Gift Card
      </button>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'issue-giftcard-modal',
    title: '🎁 Issue Digital Gift Card / Voucher',
    content,
    footer,
    size: 'md'
  });

  document.getElementById('gc-regen-code-btn')?.addEventListener('click', () => {
    const input = document.getElementById('gc-input-number');
    if (input) input.value = `GC-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
  });

  document.getElementById('cancel-gc-btn')?.addEventListener('click', () => {
    closeBoliModal();
  });

  document.getElementById('submit-gc-btn')?.addEventListener('click', async () => {
    const cardNumber = document.getElementById('gc-input-number')?.value?.trim().toUpperCase();
    const initialBalance = parseFloat(document.getElementById('gc-input-balance')?.value);
    const recipientName = document.getElementById('gc-input-name')?.value?.trim();
    const recipientEmail = document.getElementById('gc-input-email')?.value?.trim();
    const expiryDate = document.getElementById('gc-input-expiry')?.value || null;
    const notes = document.getElementById('gc-input-notes')?.value?.trim();

    if (!cardNumber) {
      toast.error('Card number is required');
      return;
    }
    if (isNaN(initialBalance) || initialBalance <= 0) {
      toast.error('Initial balance must be greater than 0');
      return;
    }

    try {
      await store.issueGiftCard({
        cardNumber,
        initialBalance,
        recipientName,
        recipientEmail,
        expiryDate,
        notes
      });
      toast.success(`Gift card ${cardNumber} issued for ${formatCurrency(initialBalance, symbol)}!`);
      closeBoliModal();
      renderCustomersComponent(container);
    } catch (err) {
      toast.error(err.message || 'Failed to issue gift card');
    }
  });
}

function openReloadGiftCardModal(card, container) {
  const symbol = store.settings.currencySymbol || '$';
  const content = `
    <div class="space-y-4 text-left">
      <div class="p-3.5 bg-orange-50/70 border border-orange-200/80 rounded-2xl">
        <div class="flex items-center justify-between">
          <span class="font-mono font-black text-sm text-slate-900">${card.cardNumber}</span>
          <span class="text-xs font-bold text-orange-900">Current Balance: <strong>${formatCurrency(card.currentBalance, symbol)}</strong></span>
        </div>
        ${card.recipientName ? `<div class="text-xs text-slate-600 mt-1">Recipient: ${card.recipientName}</div>` : ''}
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Reload Amount (${symbol}) <span class="text-red-500">*</span></label>
        <input
          id="gc-reload-amount"
          type="number"
          step="0.01"
          min="1"
          value="25.00"
          required
          class="w-full px-3 py-2 text-base font-black border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
        />
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Reload Note / Payment Reference</label>
        <input
          id="gc-reload-note"
          type="text"
          placeholder="e.g. In-store top-up via cash"
          class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
        />
      </div>
    </div>
  `;

  const footer = `
    <div class="flex items-center justify-end gap-2 w-full">
      <button id="cancel-reload-btn" type="button" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer">
        Cancel
      </button>
      <button
        id="submit-reload-btn"
        type="button"
        class="px-5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition cursor-pointer"
      >
        Confirm Reload
      </button>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'reload-giftcard-modal',
    title: `💳 Reload Gift Card — ${card.cardNumber}`,
    content,
    footer,
    size: 'sm'
  });

  document.getElementById('cancel-reload-btn')?.addEventListener('click', () => closeBoliModal());
  document.getElementById('submit-reload-btn')?.addEventListener('click', async () => {
    const amt = parseFloat(document.getElementById('gc-reload-amount')?.value);
    const note = document.getElementById('gc-reload-note')?.value?.trim();

    if (isNaN(amt) || amt <= 0) {
      toast.error('Reload amount must be greater than 0');
      return;
    }

    try {
      await store.reloadGiftCard(card.id, amt, note);
      toast.success(`Reloaded ${formatCurrency(amt, symbol)} to card ${card.cardNumber}!`);
      closeBoliModal();
      renderCustomersComponent(container);
    } catch (err) {
      toast.error(err.message || 'Failed to reload gift card');
    }
  });
}

function openGiftCardHistoryModal(card) {
  const symbol = store.settings.currencySymbol || '$';
  const txs = Array.isArray(card.transactions) ? card.transactions : [];

  const content = `
    <div class="space-y-4 text-left">
      <div class="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between">
        <div>
          <div class="font-mono font-black text-sm text-slate-900">${card.cardNumber}</div>
          <div class="text-xs text-slate-500">${card.recipientName ? `Recipient: ${card.recipientName}` : 'No recipient assigned'}</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-bold text-slate-400 uppercase">Current Balance</div>
          <div class="text-lg font-black text-emerald-600">${formatCurrency(card.currentBalance, symbol)}</div>
        </div>
      </div>

      <div class="border border-slate-200 rounded-2xl overflow-hidden max-h-[360px] overflow-y-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
            <tr>
              <th class="p-2.5">Date / Time</th>
              <th class="p-2.5">Type</th>
              <th class="p-2.5 text-right">Amount</th>
              <th class="p-2.5 text-right">Balance After</th>
              <th class="p-2.5">Notes</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${txs.length === 0 ? `
              <tr>
                <td colspan="5" class="p-6 text-center text-slate-400">No transaction entries found for this card.</td>
              </tr>
            ` : txs.map(tx => {
              const isPositive = tx.type === 'ISSUE' || tx.type === 'RELOAD';
              const typeColor = isPositive ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800';
              return `
                <tr class="hover:bg-slate-50/80">
                  <td class="p-2.5 text-slate-600 font-medium whitespace-nowrap">${new Date(tx.createdAt).toLocaleString()}</td>
                  <td class="p-2.5">
                    <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${typeColor}">
                      ${tx.type}
                    </span>
                  </td>
                  <td class="p-2.5 text-right font-extrabold ${isPositive ? 'text-emerald-600' : 'text-orange-600'}">
                    ${isPositive ? '+' : '-'}${formatCurrency(tx.amount || 0, symbol)}
                  </td>
                  <td class="p-2.5 text-right font-bold text-slate-700">
                    ${formatCurrency(tx.balanceAfter != null ? tx.balanceAfter : card.currentBalance, symbol)}
                  </td>
                  <td class="p-2.5 text-slate-500 max-w-[180px] truncate" title="${tx.notes || ''}">
                    ${tx.notes || '—'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const footer = `
    <div class="flex items-center justify-end w-full">
      <button id="close-gc-history-btn" type="button" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer">
        Close
      </button>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'giftcard-history-modal',
    title: `📜 Card Ledger — ${card.cardNumber}`,
    content,
    footer,
    size: 'lg'
  });

  document.getElementById('close-gc-history-btn')?.addEventListener('click', () => closeBoliModal());
}

// ── Add / Edit Customer Modal ──

function openCustomerFormModal(customer = null, container) {
  const isEdit = !!customer;
  const hasTx = isEdit && store.customerHasTransactions(customer.id);
  const symbol = store.settings.currencySymbol || '$';
  const progress = getLoyaltyTierProgress(customer || {});

  const content = `
    <div class="space-y-4">
      ${BoliInput({ id: 'cust-name-input', label: 'Full Name *', value: customer?.name || '', placeholder: 'e.g. Sarah Jenkins' })}
      ${BoliInput({ id: 'cust-phone-input', label: 'Phone', value: customer?.phone || '', placeholder: 'e.g. +960 777 1234' })}
      ${BoliInput({ id: 'cust-email-input', label: 'Email', type: 'email', value: customer?.email || '', placeholder: 'e.g. sarah@email.com' })}
      ${BoliTextarea({ id: 'cust-address-input', label: 'Address', value: customer?.address || '', placeholder: 'Street, area, city' })}
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4">
        ${BoliInput({ id: 'cust-limit-input', label: `Individual Credit Limit (${symbol}) — optional`, type: 'number', min: '0', step: '1', value: customer?.creditLimit != null ? String(customer.creditLimit) : '', placeholder: 'Blank = use global limit' })}
        <p class="text-[11px] text-slate-400 mt-1">Global limit: ${formatCurrency(store.getCustomerLimit(customer || {}), symbol)}</p>
      </div>
      <div class="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-amber-900">Current Loyalty Tier:</span>
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border ${progress.tier.color}">
            ${progress.tier.badge} (${progress.tier.multiplier}x Multiplier)
          </span>
        </div>
        ${BoliInput({ id: 'cust-loyalty-input', label: 'Redeemable Points Balance', type: 'number', min: '0', step: '1', value: String(customer?.loyaltyPts || 0), placeholder: '0' })}
        ${BoliInput({ id: 'cust-lifetime-input', label: 'Lifetime Earned Points (Determines Tier)', type: 'number', min: '0', step: '1', value: String(customer?.lifetimePoints != null ? customer.lifetimePoints : (customer?.loyaltyPts || 0)), placeholder: '0' })}
        <p class="text-[11px] text-amber-800 font-medium">⭐ Tiers: Bronze (0+ / 1.0x), Silver (500+ / 1.25x), Gold (1500+ / 1.5x), Platinum (3000+ / 2.0x). Every 20 pts = $1 discount at checkout.</p>
      </div>
      ${hasTx ? `<p class="text-[11px] font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">🔒 Name is locked because this customer has order/payment history. Contact details & credit limit remain editable.</p>` : ''}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-cust-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'save-cust-modal', label: isEdit ? 'Save Changes' : 'Add Customer', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'customer-form-modal',
    title: isEdit ? `Edit Customer${hasTx ? ' • ' + customer.name : ''}` : 'Add New Customer',
    content,
    footer,
    size: 'md'
  });

  const nameInput = document.getElementById('cust-name-input');
  if (hasTx && nameInput) nameInput.disabled = true;

  setTimeout(() => {
    document.getElementById('cancel-cust-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('save-cust-modal')?.addEventListener('click', async () => {
      const name = document.getElementById('cust-name-input').value.trim();
      if (!name) { toast.error('Customer name is required'); return; }
      const limitRaw = document.getElementById('cust-limit-input').value.trim();
      const limit = limitRaw === '' ? null : Math.max(0, parseFloat(limitRaw) || 0);
      const loyaltyRaw = document.getElementById('cust-loyalty-input')?.value.trim();
      const loyaltyPts = Math.max(0, parseInt(loyaltyRaw, 10) || 0);
      const lifetimeRaw = document.getElementById('cust-lifetime-input')?.value.trim();
      const lifetimePoints = Math.max(loyaltyPts, parseInt(lifetimeRaw, 10) || loyaltyPts);
      const tempCust = { ...(customer || {}), loyaltyPts, lifetimePoints };
      const nextTier = store.getCustomerLoyaltyTier(tempCust);

      if (isEdit) {
        await store.updateCustomer(customer.id, {
          name,
          phone: document.getElementById('cust-phone-input').value.trim(),
          email: document.getElementById('cust-email-input').value.trim(),
          address: document.getElementById('cust-address-input').value.trim(),
          creditLimit: limit != null ? limit : undefined,
          loyaltyPts,
          lifetimePoints,
          loyaltyTier: nextTier.id,
        });
        toast.success('Customer updated');
      } else {
        await store.addCustomer({
          name,
          phone: document.getElementById('cust-phone-input').value.trim(),
          email: document.getElementById('cust-email-input').value.trim(),
          address: document.getElementById('cust-address-input').value.trim(),
          creditLimit: limit != null ? limit : undefined,
          loyaltyPts,
          lifetimePoints,
          loyaltyTier: nextTier.id,
        });
        toast.success('Customer added');
      }
      closeBoliModal();
    });
  }, 0);
}

// ── Customer Detail (View) Modal ──

function openCustomerDetailModal(customer, container) {
  const symbol = store.settings.currencySymbol || '$';
  const balance = store.getCustomerBalance(customer.id);
  const limit = store.getCustomerLimit(customer);
  const available = store.getCustomerCreditAvailable(customer);
  const orders = store.getCustomerOrders(customer.id);
  const payments = store.getCustomerPayments(customer.id);
  const progress = getLoyaltyTierProgress(customer);

  const ordersHtml = orders.length === 0
    ? '<div class="text-center py-6 text-xs text-slate-400 italic">No orders yet</div>'
    : orders.slice(0, 30).map(o => `
      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="min-w-0">
          <div class="text-xs font-extrabold text-slate-900">#${o.id}</div>
          <div class="text-[10px] text-slate-400">${o.timestamp ? new Date(o.timestamp).toLocaleDateString() : ''} • ${(o.paymentMethod || 'cash').toUpperCase()}</div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-xs font-black ${o.status === 'REFUNDED' ? 'text-red-500 line-through' : 'text-slate-900'}">${formatCurrency(o.total || 0, symbol)}</span>
          <span class="text-[10px] font-bold text-slate-400">${o.status || ''}</span>
        </div>
      </div>
    `).join('');

  const paymentsHtml = payments.length === 0
    ? '<div class="text-center py-6 text-xs text-slate-400 italic">No account activity yet</div>'
    : payments.slice(0, 30).map(p => `
      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="min-w-0">
          <div class="text-xs font-extrabold ${p.kind === 'charge' ? 'text-red-600' : 'text-emerald-600'}">${p.kind === 'charge' ? '▲ Charge' : '▼ Payment'}</div>
          <div class="text-[10px] text-slate-400">${p.date ? new Date(p.date).toLocaleDateString() : ''} ${p.notes || p.reference ? '• ' + (p.notes || p.reference) : ''} ${p.orderId ? '• #' + p.orderId : ''}</div>
        </div>
        <span class="text-xs font-black ${p.kind === 'charge' ? 'text-red-600' : 'text-emerald-600'}">${p.kind === 'charge' ? '+' : '−'}${formatCurrency(p.amount, symbol)}</span>
      </div>
    `).join('');

  const content = `
    <div class="space-y-5">
      <div class="flex items-center gap-4">
        <div class="w-14 h-14 rounded-2xl ${avatarColor(customer.name)} flex items-center justify-center font-black text-xl shrink-0">${initials(customer.name)}</div>
        <div class="min-w-0 flex-1">
          <div class="text-lg font-black text-slate-900 truncate">${customer.name}</div>
          <div class="text-xs text-slate-400 truncate">${[customer.phone, customer.email, customer.address].filter(Boolean).join(' • ') || 'No contact details'}</div>
        </div>
        <button data-detail-pdf class="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold transition inline-flex items-center gap-1.5 shrink-0">🖨️ PDF Statement</button>
        <button data-detail-record-payment class="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold transition inline-flex items-center gap-1.5 shrink-0">💸 Record Payment</button>
      </div>

      <div class="grid grid-cols-3 gap-3">
        ${[
          { label: 'Balance', value: formatCurrency(balance, symbol), cls: balance > 0 ? 'text-orange-600' : 'text-emerald-600' },
          { label: 'Credit Limit', value: formatCurrency(limit, symbol), cls: 'text-slate-900' },
          { label: 'Available Credit', value: formatCurrency(Math.max(0, available), symbol), cls: available < 0 ? 'text-red-600' : 'text-slate-900' }
        ].map(s => `
          <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">${s.label}</div>
            <div class="text-sm font-black ${s.cls} mt-1">${s.value}</div>
          </div>
        `).join('')}
      </div>

      <div class="p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="text-2xl">${progress.tier.badge.split(' ')[0]}</span>
          <div>
            <div class="text-xs font-black text-amber-950 flex items-center gap-2">
              <span>${progress.tier.badge} Member</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-200/60 text-amber-900 font-bold">${progress.tier.multiplier}x Points Multiplier</span>
            </div>
            <div class="text-[11px] font-semibold text-amber-800 mt-0.5">
              ${customer.loyaltyPts || 0} pts balance • ${progress.lifetime} lifetime points
            </div>
          </div>
        </div>
        <div class="text-right text-xs">
          <div class="text-[10px] text-amber-800 font-bold">${progress.ptsToNext > 0 ? `${progress.ptsToNext} pts to ${progress.nextMilestone}` : 'Top Tier Maxed'}</div>
          <div class="w-32 bg-amber-200/50 rounded-full h-2 mt-1 overflow-hidden border border-amber-300">
            <div class="bg-amber-500 h-2 rounded-full" style="width: ${progress.percent}%"></div>
          </div>
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Orders (${orders.length})</h3>
        </div>
        <div class="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-52 overflow-y-auto">${ordersHtml}</div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Account Activity (${payments.length})</h3>
        </div>
        <div class="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-52 overflow-y-auto">${paymentsHtml}</div>
      </div>
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'detail-export-statement', label: '⬇️ Export Statement', variant: 'secondary' })}
      ${BoliButton({ id: 'detail-edit-customer', label: '✏️ Edit Customer', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'customer-detail-modal',
    title: 'Customer Details',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-detail-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('detail-edit-customer')?.addEventListener('click', () => {
      closeBoliModal();
      openCustomerFormModal(customer, container);
    });
    document.getElementById('detail-export-statement')?.addEventListener('click', () => {
      exportCustomerStatement(customer);
    });
    document.querySelector('[data-detail-pdf]')?.addEventListener('click', () => {
      openPdfOptionsModal(customer);
    });
    document.querySelector('[data-detail-record-payment]')?.addEventListener('click', () => {
      openRecordPaymentModal(customer);
    });
  }, 0);
}

// ── Record Payment Modal ──

function openRecordPaymentModal(customer) {
  const symbol = store.settings.currencySymbol || '$';
  const balance = store.getCustomerBalance(customer.id);
  const today = new Date().toISOString().slice(0, 10);
  const methods = store.getPaymentMethods();

  const methodOptions = [
    { value: 'cash', label: '💵 Cash' },
    { value: 'card', label: '💳 Card' },
    { value: 'qr', label: '📱 QR Pay' },
    { value: 'bankTransfer', label: '🏦 Bank Transfer' },
  ].filter(m => methods[m.value] !== false);

  const content = `
    <div class="space-y-4">
      <div class="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200">
        <div>
          <div class="text-xs font-bold text-slate-500">${customer.name}</div>
          <div class="text-[11px] text-slate-400">Current balance</div>
        </div>
        <span class="text-xl font-black ${balance > 0 ? 'text-orange-600' : 'text-emerald-600'}">${formatCurrency(Math.max(0, balance), symbol)}</span>
      </div>
      ${BoliInput({ id: 'pay-amount-input', label: `Payment Amount (${symbol}) *`, type: 'number', min: '0.01', step: '0.01', value: balance > 0 ? String(balance) : '' })}
      ${BoliSelect({ id: 'pay-method-input', label: 'Payment Method', selectedValue: 'cash', options: methodOptions })}
      ${BoliInput({ id: 'pay-reference-input', label: 'Reference (optional)', value: '', placeholder: 'Receipt #, transfer ref, etc.' })}
      ${BoliTextarea({ id: 'pay-notes-input', label: 'Notes (optional)', value: '', placeholder: 'e.g. Payment towards account' })}
      ${BoliInput({ id: 'pay-date-input', label: 'Date', type: 'date', value: today })}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-pay-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'save-pay-modal', label: 'Record Payment', variant: 'primary', icon: '💸', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'record-payment-modal',
    title: 'Record Customer Payment',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-pay-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('save-pay-modal')?.addEventListener('click', async () => {
      const amount = parseFloat(document.getElementById('pay-amount-input').value);
      if (!amount || amount <= 0) { toast.error('Enter a payment amount'); return; }
      if (amount > balance + 0.001) { toast.error(`Amount exceeds current balance (${formatCurrency(balance, symbol)}).`); return; }
      const dateVal = document.getElementById('pay-date-input').value || today;
      await store.addCustomerPayment({
        customerId: customer.id,
        kind: 'payment',
        amount,
        method: document.getElementById('pay-method-input').value || 'cash',
        reference: document.getElementById('pay-reference-input').value.trim(),
        notes: document.getElementById('pay-notes-input').value.trim(),
        date: new Date(`${dateVal}T00:00:00`).toISOString(),
        orderId: null,
      });
      toast.success(`${formatCurrency(amount, symbol)} recorded for ${customer.name}`);
      closeBoliModal();
    });
  }, 0);
}

// ── Export: Statements / Payments / Credit Transactions ──

const EXPORT_RANGES = [
  { value: 'all', label: 'All Dates' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'month', label: 'This Month' },
];

function expandExportRange(value) {
  const today = new Date();
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  switch (value) {
    case 'today': return { start: fmt(today), end: fmt(today) };
    case '7d': return { start: fmt(new Date(y, m, d - 7)), end: fmt(today) };
    case '30d': return { start: fmt(new Date(y, m, d - 30)), end: fmt(today) };
    case 'month': return { start: fmt(new Date(y, m, 1)), end: fmt(new Date(y, m + 1, 0)) };
    default: return { start: null, end: null };
  }
}

function customerName(cid) {
  return (store.customers.find(c => c.id === cid) || {}).name || String(cid || '');
}

function ledgerRows(range) {
  return (store.payments || [])
    .map(p => ({ ...p, _d: isoDate(p.date) }))
    .filter(p => inDateRange(p._d, range.start, range.end))
    .sort((a, b) => String(a._d).localeCompare(String(b._d)) || String(a.id).localeCompare(String(b.id)));
}

function openExportModal(container) {
  const symbol = store.settings.currencySymbol || '$';
  let range = 'all';

  const optionCards = [
    { id: 'statements', icon: '📄', title: 'Customer Statements (CSV)', desc: 'Per-customer summary — opening balance, charges, payments & closing balance.' },
    { id: 'payments', icon: '💸', title: 'Payments (CSV)', desc: 'Every credit payment recorded against customer accounts.' },
    { id: 'transactions', icon: '🧾', title: 'Credit Transactions (CSV)', desc: 'Full account ledger — every charge & payment with order reference.' },
    { id: 'pdf', icon: '🖨️', title: 'Customer Statement (PDF)', desc: 'Professional letterhead statement, itemized orders, A4 or A5, with page numbers.' },
  ];

  const content = `
    <div class="space-y-5">
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Date Range</label>
        <select id="export-range-input" class="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
          ${EXPORT_RANGES.map(r => `<option value="${r.value}" ${range === r.value ? 'selected' : ''}>${r.label}</option>`).join('')}
        </select>
      </div>
      <div id="pdf-options-wrap" class="grid grid-cols-1 sm:grid-cols-2 gap-3 hidden">
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Customer</label>
          <select id="pdf-customer-input" class="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
            ${(store.customers || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Paper Size</label>
          <select id="pdf-size-input" class="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 focus:border-orange-500 focus:outline-none cursor-pointer">
            <option value="a4">A4 — Portrait (210 × 297 mm)</option>
            <option value="a5">A5 — Portrait (148 × 210 mm)</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Export Type</label>
        <div class="space-y-2.5">
          ${optionCards.map(opts => `
            <button data-export-type="${opts.id}" class="w-full text-left p-4 rounded-2xl border-2 transition cursor-pointer ${opts.id === 'transactions' ? 'border-orange-500 bg-orange-50/50' : 'border-slate-200 hover:border-slate-300'}">
              <div class="flex items-center gap-3">
                <span class="text-xl shrink-0">${opts.icon}</span>
                <div class="min-w-0">
                  <div class="text-sm font-extrabold text-slate-900">${opts.title}</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">${opts.desc}</div>
                </div>
                <span data-export-check="${opts.id}" class="${opts.id === 'transactions' ? 'opacity-100' : 'opacity-0'} ml-auto text-orange-500 text-lg">✓</span>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
      <p class="text-[11px] text-slate-400">CSV exports open in Excel, Google Sheets &amp; Numbers. PDF statements include your store letterhead, itemized orders and "Page X of Y" numbering. Currency: ${symbol}</p>
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-export-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'run-export-modal', label: '⬇️ Export CSV', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'customer-export-modal',
    title: 'Export Customer Data',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    let exportType = 'transactions';
    document.getElementById('cancel-export-modal')?.addEventListener('click', closeBoliModal);
    document.querySelectorAll('[data-export-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        exportType = btn.getAttribute('data-export-type');
        document.querySelectorAll('[data-export-type]').forEach(b => {
          const active = b.getAttribute('data-export-type') === exportType;
          b.classList.toggle('border-orange-500', active);
          b.classList.toggle('bg-orange-50/50', active);
          b.classList.toggle('border-slate-200', !active);
          const check = b.querySelector('[data-export-check]');
          if (check) check.classList.toggle('opacity-0', !active);
        });
        const pdfWrap = document.getElementById('pdf-options-wrap');
        if (pdfWrap) pdfWrap.classList.toggle('hidden', exportType !== 'pdf');
      });
    });
    document.getElementById('export-range-input')?.addEventListener('change', (e) => { range = e.target.value; });
    document.getElementById('run-export-modal')?.addEventListener('click', () => {
      if (exportType === 'pdf') {
        closeBoliModal();
        const custId = document.getElementById('pdf-customer-input')?.value;
        const size = document.getElementById('pdf-size-input')?.value || 'a4';
        const customer = store.customers.find(c => c.id === custId);
        if (!customer) { toast.error('Select a customer to export'); return; }
        openPdfOptionsModal(customer, size);
        return;
      }
      const bounds = expandExportRange(range);
      runCustomerExport(exportType, bounds, symbol);
      closeBoliModal();
      toast.success('Export downloaded');
    });
  }, 0);
}

// ── PDF options (paper size chooser) ──

function openPdfOptionsModal(customer, preselectSize = 'a4') {
  const symbol = store.settings.currencySymbol || '$';
  const content = `
    <div class="space-y-5">
      <div class="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
        <div class="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center text-xl shrink-0">🖨️</div>
        <div class="min-w-0">
          <div class="font-extrabold text-slate-900 text-sm">PDF Customer Statement</div>
          <div class="text-xs text-slate-400 mt-0.5">${customer.name} • ${formatCurrency(store.getCustomerBalance(customer.id), symbol)} balance</div>
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Paper Size</label>
        <div class="grid grid-cols-2 gap-3">
          ${[
            { value: 'a4', icon: '📄', name: 'A4', desc: '210 × 297 mm • best for long statements' },
            { value: 'a5', icon: '📄', name: 'A5', desc: '148 × 210 mm • compact' },
          ].map(s => `
            <button data-pdf-size="${s.value}" class="p-4 rounded-2xl border-2 text-left transition cursor-pointer ${s.value === preselectSize ? 'border-orange-500 bg-orange-50/50' : 'border-slate-200 hover:border-slate-300'}">
              <div class="text-lg">${s.icon}</div>
              <div class="text-sm font-extrabold text-slate-900 mt-1">${s.name}</div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-snug">${s.desc}</div>
              <div data-size-check="${s.value}" class="text-orange-500 text-sm ${s.value === preselectSize ? '' : 'opacity-0'}">✓</div>
            </button>
          `).join('')}
        </div>
      </div>
      <p class="text-[11px] text-slate-400">Includes logo letterhead, itemized orders, balance summary and "Page X of Y" page numbers.</p>
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-pdf-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'generate-pdf-modal', label: 'Generate PDF', variant: 'primary', icon: '🖨️', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'pdf-options-modal',
    title: 'Export PDF Statement',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    let size = preselectSize;
    document.getElementById('cancel-pdf-modal')?.addEventListener('click', closeBoliModal);
    document.querySelectorAll('[data-pdf-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        size = btn.getAttribute('data-pdf-size');
        document.querySelectorAll('[data-pdf-size]').forEach(b => {
          const active = b.getAttribute('data-pdf-size') === size;
          b.classList.toggle('border-orange-500', active);
          b.classList.toggle('bg-orange-50/50', active);
          b.classList.toggle('border-slate-200', !active);
          const check = b.querySelector('[data-size-check]');
          if (check) check.classList.toggle('opacity-0', !active);
        });
      });
    });
    document.getElementById('generate-pdf-modal')?.addEventListener('click', () => {
      closeBoliModal();
      generateStatementPdf(customer, size);
    });
  }, 0);
}

function runCustomerExport(type, bounds, symbol) {
  const stamp = new Date().toISOString().slice(0, 10);
  const customers = store.customers || [];
  const rows = (store.payments || []);

  if (type === 'statements') {
    const csv = [['Customer Statement Export', '', '', stamp], ['Date Range', bounds.start || 'All', bounds.end || '', '']];
    csv.push([]);
    csv.push(['Customer ID', 'Name', 'Phone', 'Email', 'Opening Balance', 'Charges (Credit)', 'Payments', 'Closing Balance', 'Credit Limit']);
    customers.forEach(c => {
      const cRows = rows.filter(p => p.customerId === c.id);
      const before = cRows.filter(p => !inDateRange(isoDate(p.date), bounds.start, bounds.end) && bounds.start && String(isoDate(p.date)) < String(bounds.start));
      const inRange = bounds.start ? cRows.filter(p => inDateRange(isoDate(p.date), bounds.start, bounds.end)) : cRows;

      let opening = 0;
      before.forEach(p => { opening += (p.kind === 'charge' ? 1 : -1) * (Number(p.amount) || 0); });
      let charges = 0, pays = 0;
      inRange.forEach(p => { if (p.kind === 'charge') charges += Number(p.amount) || 0; else pays += Number(p.amount) || 0; });
      const closing = opening + charges - pays;

      csv.push([
        c.id, c.name, c.phone || '', c.email || '',
        round2(opening).toFixed(2), round2(charges).toFixed(2), round2(pays).toFixed(2), round2(closing).toFixed(2),
        store.getCustomerLimit(c).toFixed(2),
      ]);
    });
    downloadCSV(`customer-statements-${stamp}.csv`, csv);
    return;
  }

  if (type === 'payments') {
    const data = ledgerRows(bounds).filter(p => p.kind === 'payment');
    const csv = [['Date', 'Customer ID', 'Customer Name', 'Method', 'Amount', 'Reference', 'Notes']];
    data.forEach(p => csv.push([isoDate(p.date), p.customerId, customerName(p.customerId), p.method || 'account', round2(p.amount).toFixed(2), p.reference || '', p.notes || '']));
    downloadCSV(`customer-payments-${stamp}.csv`, csv);
    return;
  }

  // transactions (full ledger)
  const data = ledgerRows(bounds);
  const csv = [['Date', 'Customer ID', 'Customer Name', 'Type', 'Method', 'Amount', 'Reference', 'Notes', 'Order #']];
  data.forEach(p => csv.push([
    isoDate(p.date), p.customerId, customerName(p.customerId),
    p.kind === 'charge' ? 'Charge (Debit)' : 'Payment (Credit)',
    p.method || 'account',
    round2(p.amount).toFixed(2), p.reference || '', p.notes || '', p.orderId || '',
  ]));
  downloadCSV(`credit-transactions-${stamp}.csv`, csv);
}

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

// ── Export: single customer full statement (detail view) ──

function exportCustomerStatement(customer) {
  const symbol = store.settings.currencySymbol || '$';
  const rows = (store.payments || []).filter(p => p.customerId === customer.id).slice()
    .sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)) || String(a.id).localeCompare(String(b.id)));

  const charges = rows.filter(p => p.kind === 'charge').reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const pays = rows.filter(p => p.kind === 'payment').reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const closing = round2(charges - pays);
  const stamp = new Date().toISOString().slice(0, 10);

  const csv = [
    ['CUSTOMER STATEMENT'],
    ['Exported On', stamp],
    ['Customer ID', customer.id],
    ['Name', customer.name],
    ['Phone', customer.phone || ''],
    ['Email', customer.email || ''],
    ['Address', customer.address || ''],
    ['Credit Limit', store.getCustomerLimit(customer).toFixed(2)],
    ['Currency', symbol],
    [''],
    ['Date', 'Type', 'Method', 'Reference', 'Notes', 'Order #', 'Amount'],
  ];

  rows.forEach(p => csv.push([
    isoDate(p.date),
    p.kind === 'charge' ? 'Charge (Debit)' : 'Payment (Credit)',
    p.method || 'account',
    p.reference || '',
    p.notes || '',
    p.orderId || '',
    `${p.kind === 'charge' ? '+' : '−'}${round2(p.amount).toFixed(2)}`,
  ]));

  csv.push([]);
  csv.push(['SUMMARY']);
  csv.push(['Total Charges (Credit)', round2(charges).toFixed(2)]);
  csv.push(['Total Payments', round2(pays).toFixed(2)]);
  csv.push(['Outstanding Balance', round2(closing).toFixed(2)]);

  downloadCSV(`statement-${customer.name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase()}-${stamp}.csv`, csv);
}

// ── PDF Customer Statement ──

function pdfFormat(num) { return Number(num || 0).toFixed(2); }

/**
 * Loads a logo (remote or data URL) into a PNG data-url so it can be embedded in the PDF.
 * @returns {Promise<{dataUrl:string,w:number,h:number}|null>}
 */
function fetchLogoDataUrl(url) {
  if (!url) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 5000);
    const finish = (v) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } };
    img.onload = () => {
      try {
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        finish({ dataUrl: c.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight });
      } catch (_) { finish(null); }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

/**
 * Generates a PDF customer statement (A4 or A5) with logo letterhead on every page,
 * itemized orders, balance summary and "Page X of Y" numbering.
 */
async function generateStatementPdf(customer, size = 'a4') {
  const JS = window.jspdf && window.jspdf.jsPDF;
  if (!JS || typeof JS.API.autoTable !== 'function') {
    toast.error('PDF engine (jsPDF) not loaded — check connectivity, or use CSV export instead.');
    return;
  }

  const settings = store.settings;
  const outlet = (store.outlets || []).find(o => o.id === (settings.activeOutletId || 'o1'));
  const shopName = outlet?.name || settings.shopName || 'BoliFlow Cafe';
  const shopPhone = outlet?.phone || settings.shopPhone || '';
  const shopAddress = outlet?.address || settings.shopAddress || '';
  const shopLine = [shopAddress, shopPhone].filter(Boolean).join('  •  ');
  const symbol = settings.currencySymbol || '$';
  const logo = await fetchLogoDataUrl(outlet?.logo || settings.shopLogo || '');

  const isA5 = size === 'a5';
  const S = isA5 ? { w: 148, h: 210, m: 9 } : { w: 210, h: 297, m: 12 };

  const doc = new JS({ orientation: 'portrait', unit: 'mm', format: size });
  const W = S.w, H = S.h, MRG = S.m;

  const ink = [30, 41, 59];
  const muted = [100, 116, 139];
  const orange = [249, 115, 22];
  const orangeLight = [255, 237, 213];
  const line = [226, 232, 240];
  const fieldColl = [241, 245, 249];
  const subSl = [248, 250, 252];

  // scale helpers
  const fs = { name: isA5 ? 14 : 17, sub: isA5 ? 6.5 : 8, title: isA5 ? 11 : 14, metaL: isA5 ? 6 : 7, metaV: isA5 ? 7.5 : 9, boxL: isA5 ? 5.5 : 7, boxV: isA5 ? 9 : 12, th: isA5 ? 7 : 8.5, td: isA5 ? 6.8 : 8, foot: isA5 ? 6 : 7.5, heading: isA5 ? 8 : 10 };
  const px = (v) => (isA5 ? Math.round(v * 0.72) : v); // simple optical scale for gaps

  // ── data ──
  const ledger = (store.payments || []).filter(p => p.customerId === customer.id)
    .sort((a, b) => isoDate(a.date).localeCompare(isoDate(b.date)) || String(a.id).localeCompare(String(b.id)));
  const totalCharges = ledger.filter(p => p.kind === 'charge').reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const totalPayments = ledger.filter(p => p.kind === 'payment').reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const closing = Math.round((totalCharges - totalPayments) * 100) / 100;

  const tableRows = ledger.map(p => {
    if (p.kind === 'charge') {
      const order = store.orders.find(o => o.id === p.orderId);
      const orderRef = order?.orderNo || p.reference || p.orderId || p.id;
      let desc = `Order ${orderRef} — Charge`;
      if (order?.items?.length) {
        desc += '\n' + order.items.map(i => {
          const mods = (i.modifiers || []).length ? ` (${i.modifiers.map(m => (m.name || '')).join(', ')})` : '';
          return `• ${i.qty} x ${i.name}${mods} ${i.prepNotes ? '«' + i.prepNotes + '»' : ''} = ${formatCurrency(i.total || i.qty * i.price, symbol)}`;
        }).join('\n');
      }
      if (order == null && p.notes) desc += '\n' + p.notes;
      return { date: isoDate(p.date), desc, amt: `+${pdfFormat(p.amount)}`, bold: false };
    }
    const lines = [`Payment — ${p.method || 'account'}`];
    if (p.reference) lines.push(`Ref: ${p.reference}`);
    if (p.notes) lines.push(p.notes);
    return { date: isoDate(p.date), desc: lines.join('\n'), amt: `-${pdfFormat(p.amount)}`, bold: false };
  });

  const totalW = W - MRG * 2;
  const dateW = isA5 ? 15 : 21;
  const amtW = isA5 ? 20 : 27;
  const descW = totalW - dateW - amtW;

  // ── page 1 letterhead ──
  let y = MRG;
  const logoBoxH = isA5 ? 10 : 12;
  let logoW = 0;
  if (logo) {
    logoW = Math.min(isA5 ? 26 : 32, logoBoxH * (logo.w / logo.h));
    doc.addImage(logo.dataUrl, 'PNG', MRG, y, logoW, logoBoxH);
  } else {
    // brand mark fallback when no logo present
    doc.setFillColor(...orange);
    doc.roundedRect(MRG, y, logoBoxH, logoBoxH, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isA5 ? 12 : 14);
    doc.text((shopName.trim()[0] || 'B').toUpperCase(), MRG + logoBoxH / 2, y + logoBoxH * 0.72, { align: 'center' });
  }
  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.name);
  doc.text(shopName, MRG + logoW + 3, y + (isA5 ? 5 : 6));
  if (shopLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.sub);
    doc.setTextColor(...muted);
    doc.text(shopLine, MRG + logoW + 3, y + (isA5 ? 9 : 11));
  }
  const bankLines = [];
  if (outlet?.bankAccountName) bankLines.push(`Bank Account Name: ${outlet.bankAccountName}`);
  if (outlet?.bankAccountNumber) bankLines.push(`Bank Account Number: ${outlet.bankAccountNumber}`);
  const bankStart = y + (isA5 ? 11.5 : 14.5);
  const bankStep = isA5 ? 3.2 : 4;
  bankLines.forEach((line, i) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.sub);
    doc.setTextColor(...muted);
    doc.text(line, MRG + logoW + 3, bankStart + i * bankStep);
  });
  const ruleY = y + logoBoxH + 3 + (bankLines.length ? ((isA5 ? 4 : 5) + (bankLines.length - 1) * bankStep) : 0);
  doc.setDrawColor(...orange);
  doc.setLineWidth(1.1);
  doc.line(MRG, ruleY, W - MRG, ruleY);

  // title
  y = ruleY + (isA5 ? 7 : 9);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.title);
  doc.setTextColor(...ink);
  doc.text('CUSTOMER STATEMENT', W / 2, y, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fs.sub);
  doc.setTextColor(...muted);
  doc.text(`For ${customer.name}`, W / 2, y + 4, { align: 'center' });

  // info card (two columns)
  const cardTop = y + (isA5 ? 9 : 11);
  const lh = isA5 ? 3.4 : 4.2;
  const rowsCount = Math.max([customer.name, customer.phone, customer.email, customer.address].filter(Boolean).length, 4);
  const cardH = rowsCount * lh + (isA5 ? 7 : 9);
  doc.setFillColor(...fieldColl);
  doc.roundedRect(MRG, cardTop, totalW, cardH, 2, 2, 'F');
  let cy = cardTop + (isA5 ? 3.4 : 4.4);
  const colMid = MRG + totalW / 2 + 1;
  const drawMeta = (label, value, x, yy) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.metaL);
    doc.setTextColor(...muted);
    doc.text(label.toUpperCase(), x, yy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.metaV);
    doc.setTextColor(...ink);
    const isRight = x === colMid;
    doc.text(String(value || '—'), x + (isRight ? (isA5 ? 23 : 30) : (isA5 ? 15 : 19)), yy);
  };
  drawMeta('Name', customer.name, MRG + 3, cy);
  drawMeta('Period', 'All activity to date', colMid, cy);
  cy += lh;
  drawMeta('Phone', customer.phone, MRG + 3, cy);
  drawMeta('Issued', new Date().toLocaleDateString(), colMid, cy);
  cy += lh;
  drawMeta('Email', customer.email, MRG + 3, cy);
  drawMeta('Balance', `${symbol}${pdfFormat(closing)}`, colMid, cy);
  cy += lh;
  drawMeta('Address', customer.address, MRG + 3, cy);
  drawMeta('Store', outlet?.name || shopName, colMid, cy);
  const cardBottom = cardTop + cardH;

  // summary strip
  const boxes = [
    { label: 'Opening Balance', value: `${symbol}${pdfFormat(0)}`, bg: subSl },
    { label: 'Total Charges', value: `${symbol}${pdfFormat(totalCharges)}`, bg: subSl },
    { label: 'Total Payments', value: `${symbol}${pdfFormat(totalPayments)}`, bg: subSl },
    { label: 'Outstanding Balance', value: `${symbol}${pdfFormat(closing)}`, bg: orangeLight },
  ];
  const boxGap = 2;
  const boxW = (totalW - boxGap * 3) / 4;
  const boxH = isA5 ? 9 : 12;
  const boxTop = cardBottom + 4;
  boxes.forEach((b, i) => {
    const bx = MRG + i * (boxW + boxGap);
    doc.setFillColor(...b.bg);
    doc.setDrawColor(...line);
    doc.setLineWidth(0.2);
    doc.roundedRect(bx, boxTop, boxW, boxH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fs.boxL);
    doc.setTextColor(...muted);
    doc.text(b.label.toUpperCase(), bx + boxW / 2, boxTop + (isA5 ? 3 : 4), { align: 'center', maxWidth: boxW - 2 });
    doc.setTextColor(...ink);
    doc.setFontSize(fs.boxV);
    doc.text(b.value, bx + boxW / 2, boxTop + (isA5 ? 6.5 : 8.6), { align: 'center' });
  });
  const tableTop = boxTop + boxH + 5;

  // ── transactions table ──
  const st = fs.td, th = fs.th;
  if (tableRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(st);
    doc.setTextColor(...muted);
    doc.text('No account activity for this customer yet.', W / 2, tableTop + 10, { align: 'center' });
  } else {
    doc.autoTable({
      head: [['Date', 'Description', 'Amount']],
      body: tableRows.map(r => [r.date, r.desc, r.amt]),
      startY: tableTop,
      margin: { top: MRG + (isA5 ? 7 : 9), left: MRG, right: MRG, bottom: MRG + (isA5 ? 8 : 10) },
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: st, cellPadding: isA5 ? 1 : 1.7, textColor: ink, lineColor: line, lineWidth: 0.15, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: orange, textColor: 255, fontSize: th, fontStyle: 'bold', halign: 'left' },
      alternateRowStyles: { fillColor: subSl },
      columnStyles: {
        0: { cellWidth: dateW, textColor: muted, fontStyle: 'normal' },
        1: { cellWidth: descW },
        2: { cellWidth: amtW, halign: 'right', fontStyle: 'normal' },
      },
      didDrawPage: (data) => {
        if (data.pageNumber === 1) return;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isA5 ? 6.5 : 7.5);
        doc.setTextColor(...ink);
        doc.text(shopName, MRG, MRG + 2);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...muted);
        doc.text(`Customer Statement — ${customer.name} (continued)`, MRG, MRG + 4.6);
        doc.setDrawColor(...orange);
        doc.setLineWidth(0.5);
        doc.line(MRG, MRG + 6, W - MRG, MRG + 6);
      },
    });
  }

  // ── balance summary (bottom) ──
  let yEnd = tableRows.length ? doc.lastAutoTable.finalY + 6 : tableTop + 16;
  const sumNeeds = isA5 ? 24 : 30;
  if (H - MRG - 6 - yEnd < sumNeeds) {
    doc.addPage();
    yEnd = MRG + (isA5 ? 6 : 8);
  }
  const sw = Math.min(totalW, isA5 ? 70 : 84);
  const sx = W - MRG - sw;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fs.heading);
  doc.setTextColor(...ink);
  doc.text('BALANCE SUMMARY', sx, yEnd);
  doc.setDrawColor(...orange);
  doc.setLineWidth(0.6);
  doc.line(sx, yEnd + 1.5, sx + sw, yEnd + 1.5);
  let sy = yEnd + (isA5 ? 4.5 : 5.5);
  const summaryRows = [
    { label: 'Opening Balance', value: `${symbol}${pdfFormat(0)}` },
    { label: 'Total Charges (Credit)', value: `${symbol}${pdfFormat(totalCharges)}` },
    { label: 'Total Payments', value: `${symbol}${pdfFormat(totalPayments)}` },
    { label: 'Outstanding Balance', value: `${symbol}${pdfFormat(closing)}` },
  ];
  summaryRows.forEach((r, i) => {
    const isLast = i === summaryRows.length - 1;
    doc.setFont('helvetica', isLast ? 'bold' : 'normal');
    doc.setFontSize(isLast ? isA5 ? 8 : 9.5 : st);
    doc.setTextColor(...(isLast ? ink : muted));
    doc.text(r.label, sx, sy);
    doc.text(r.value, sx + sw, sy, { align: 'right' });
    if (isLast) {
      doc.setFillColor(...orangeLight);
      const by = sy - (isA5 ? 1.6 : 1.8);
      doc.roundedRect(sx - 1.5, by, sw + 3, (isA5 ? 4 : 4.8), 1.2, 1.2, 'F');
      doc.text(r.label, sx, sy);
      doc.text(r.value, sx + sw, sy, { align: 'right' });
    }
    sy += isA5 ? 4 : 5;
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fs.foot - 0.5);
  doc.setTextColor(...muted);
  doc.text('Thank you for your custom. This statement was generated by BoliFlow POS.',
    W / 2, H - (isA5 ? 10 : 12), { align: 'center' });

  // ── footer page numbers (after all pages known) ──
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    const fy = H - (isA5 ? 5 : 6);
    doc.setDrawColor(...line);
    doc.setLineWidth(0.2);
    doc.line(MRG, fy - 1.6, W - MRG, fy - 1.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fs.foot);
    doc.setTextColor(...muted);
    doc.text(shopName, MRG, fy);
    doc.text(`Page ${i} of ${n}`, W / 2, fy, { align: 'center' });
    doc.text(`Issued ${new Date().toLocaleDateString()}`, W - MRG, fy, { align: 'right' });
  }

  const nameSlug = customer.name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').toLowerCase() || 'customer';
  doc.save(`statement-${nameSlug}-${size.toUpperCase()}-${new Date().toISOString().slice(0, 10)}.pdf`);
  toast.success('PDF statement downloaded');
}