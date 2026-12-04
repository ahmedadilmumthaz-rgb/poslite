// BoliFlow POS — Expense Management Component
// Full-featured operational expense tracking, category breakdowns, and exportable financial reports.

import { store } from '../store.js';
import { api } from '../api-client.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliInput, BoliSelect } from '../../src/ui/input.js';
import { BoliStatGroup } from '../../src/ui/stat-card.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { toast } from '../toast.js';

export const EXPENSE_CATEGORIES = [
  { id: 'INGREDIENTS', label: '🍎 Ingredients & Food Supplies', color: 'bg-amber-100 text-amber-800' },
  { id: 'SUPPLIES', label: '📦 Packaging & Store Supplies', color: 'bg-orange-100 text-orange-800' },
  { id: 'UTILITIES', label: '💡 Utilities (Water, Power, Net)', color: 'bg-blue-100 text-blue-800' },
  { id: 'RENT', label: '🏢 Rent & Facility Leases', color: 'bg-purple-100 text-purple-800' },
  { id: 'SALARIES', label: '👥 Staff Wages & Payroll', color: 'bg-emerald-100 text-emerald-800' },
  { id: 'MAINTENANCE', label: '🔧 Repairs & Maintenance', color: 'bg-slate-200 text-slate-800' },
  { id: 'MARKETING', label: '📣 Marketing & Promotion', color: 'bg-pink-100 text-pink-800' },
  { id: 'OTHER', label: '📑 General & Other Expenses', color: 'bg-slate-100 text-slate-700' },
];

export const EXPENSE_PAYMENT_METHODS = [
  { id: 'CASH', label: '💵 Cash' },
  { id: 'CARD', label: '💳 Credit / Debit Card' },
  { id: 'BANK_TRANSFER', label: '🏦 Bank Transfer' },
  { id: 'QR_PAY', label: '📱 QR Pay' },
  { id: 'OTHER', label: '🧾 Other / Cheque' },
];

// Module State
let activePreset = 'month'; // 'today' | 'yesterday' | 'week' | 'month' | 'last_month' | 'all' | 'custom'
let filterCategory = 'ALL';
let filterSearch = '';
let customStartDate = '';
let customEndDate = '';

export function renderExpensesComponent(container) {
  const symbol = store.settings.currencySymbol || '$';

  // Compute dates for active preset
  const { from, to } = computeDateRange(activePreset, customStartDate, customEndDate);

  // Filter expenses
  let filtered = (store.expenses || []).slice();

  if (filterCategory && filterCategory !== 'ALL') {
    filtered = filtered.filter(e => (e.category || 'OTHER').toUpperCase() === filterCategory.toUpperCase());
  }

  if (filterSearch && filterSearch.trim()) {
    const q = filterSearch.toLowerCase().trim();
    filtered = filtered.filter(e =>
      (e.title || '').toLowerCase().includes(q) ||
      (e.reference || '').toLowerCase().includes(q) ||
      (e.notes || '').toLowerCase().includes(q)
    );
  }

  if (from || to) {
    const fromTime = from ? new Date(from.length <= 10 ? from + 'T00:00:00' : from).getTime() : 0;
    const toTime = to ? new Date(to.length <= 10 ? to + 'T23:59:59.999' : to).getTime() : Infinity;
    filtered = filtered.filter(e => {
      const t = new Date(e.date || e.createdAt).getTime();
      return t >= fromTime && t <= toTime;
    });
  }

  // Summary Metrics
  const totalAmount = filtered.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
  const expenseCount = filtered.length;

  const categoryTotals = {};
  let cashTotal = 0;
  let nonCashTotal = 0;

  filtered.forEach(e => {
    const amt = parseFloat(e.amount) || 0;
    const cat = (e.category || 'OTHER').toUpperCase();
    categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;

    const pm = (e.paymentMethod || 'CASH').toUpperCase();
    if (pm === 'CASH') cashTotal += amt;
    else nonCashTotal += amt;
  });

  let topCategoryName = 'None';
  let topCategoryAmount = 0;
  Object.entries(categoryTotals).forEach(([cat, amt]) => {
    if (amt > topCategoryAmount) {
      topCategoryAmount = amt;
      const found = EXPENSE_CATEGORIES.find(c => c.id === cat);
      topCategoryName = found ? found.label.replace(/^[^\s]+\s*/, '') : cat;
    }
  });

  // Category filter options
  const categoryOptions = [
    { value: 'ALL', label: 'All Categories' },
    ...EXPENSE_CATEGORIES.map(c => ({ value: c.id, label: c.label })),
  ];

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50 space-y-6">
      <!-- HEADER -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Expenses Management</h1>
          <p class="text-slate-400 text-sm mt-0.5">Track vendor payments, overhead, and operating expenses</p>
        </div>
        <div class="flex items-center gap-3">
          ${BoliButton({ id: 'export-expenses-btn', label: 'Export', variant: 'secondary', icon: '📊' })}
          ${BoliButton({ id: 'record-expense-btn', label: 'Record Expense', variant: 'primary', icon: '➕' })}
        </div>
      </div>

      <!-- FILTER BAR -->
      ${BoliCard({
        className: 'p-4',
        content: `
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <!-- Date Presets -->
            <div class="flex flex-wrap items-center gap-1.5" id="expense-date-presets">
              ${[
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'Last 7 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ].map(p => `
                <button data-preset="${p.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${activePreset === p.id ? 'bg-orange-500 text-white shadow-sm shadow-orange-500/20' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">
                  ${p.label}
                </button>
              `).join('')}
            </div>

            <!-- Custom Date Inputs (shown when custom) -->
            <div id="expense-custom-date-box" class="flex items-center gap-2 ${activePreset === 'custom' ? '' : 'hidden'}">
              <input type="date" id="expense-from-date" value="${customStartDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <span class="text-slate-400 text-xs font-bold">to</span>
              <input type="date" id="expense-to-date" value="${customEndDate}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
              <button id="expense-apply-date-btn" class="h-9 px-3.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition">Apply</button>
            </div>

            <!-- Search & Category Filters -->
            <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <input type="text" id="expense-search-input" value="${filterSearch}" placeholder="Search expenses..." class="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 w-full sm:w-48" />
              <select id="expense-category-filter" class="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500/30">
                ${categoryOptions.map(o => `<option value="${o.value}" ${filterCategory === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
              </select>
            </div>
          </div>
        `
      })}

      <!-- STAT CARDS -->
      ${BoliStatGroup({
        stats: [
          { label: 'Total Expenses', value: formatCurrency(totalAmount, symbol), subtext: `${expenseCount} entries recorded`, icon: '💸', trendColor: 'text-red-500' },
          { label: 'Top Spending Category', value: topCategoryName, subtext: topCategoryAmount > 0 ? formatCurrency(topCategoryAmount, symbol) : 'No spend', icon: '📊' },
          { label: 'Cash Outflow', value: formatCurrency(cashTotal, symbol), subtext: 'Paid via cash register', icon: '💵' },
          { label: 'Bank / Card Outflow', value: formatCurrency(nonCashTotal, symbol), subtext: 'Paid via bank or card', icon: '🏦' },
        ],
        className: 'mb-6'
      })}

      <!-- EXPENSES TABLE -->
      ${BoliCard({
        className: 'overflow-hidden border border-slate-200/80 shadow-sm',
        content: `
          <div class="p-5 border-b border-slate-100 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-base font-bold text-slate-900">Recorded Expenses</span>
              <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-extrabold">${filtered.length}</span>
            </div>
            <div class="text-xs text-slate-400 font-medium">Sorted by newest date</div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th class="py-3 px-5">Date</th>
                  <th class="py-3 px-4">Title / Description</th>
                  <th class="py-3 px-4">Category</th>
                  <th class="py-3 px-4">Paid Via</th>
                  <th class="py-3 px-4">Ref / Invoice #</th>
                  <th class="py-3 px-4 text-right">Amount</th>
                  <th class="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 text-xs">
                ${filtered.length > 0 ? filtered.map(e => {
                  const catObj = EXPENSE_CATEGORIES.find(c => c.id === (e.category || '').toUpperCase()) || { label: e.category || 'Other', color: 'bg-slate-100 text-slate-700' };
                  const pmObj = EXPENSE_PAYMENT_METHODS.find(p => p.id === (e.paymentMethod || '').toUpperCase()) || { label: e.paymentMethod || 'Cash' };
                  return `
                    <tr class="hover:bg-slate-50/80 transition group">
                      <td class="py-3.5 px-5 font-semibold text-slate-500 whitespace-nowrap">
                        ${formatDate(e.date || e.createdAt, true)}
                      </td>
                      <td class="py-3.5 px-4 font-bold text-slate-800">
                        <div>${escapeHtml(e.title || 'Untitled Expense')}</div>
                        ${e.notes ? `<div class="text-[11px] text-slate-400 font-normal mt-0.5">${escapeHtml(e.notes)}</div>` : ''}
                      </td>
                      <td class="py-3.5 px-4 whitespace-nowrap">
                        <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${catObj.color}">
                          ${catObj.label.replace(/^[^\s]+\s*/, '')}
                        </span>
                      </td>
                      <td class="py-3.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                        ${pmObj.label}
                      </td>
                      <td class="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                        ${e.reference ? escapeHtml(e.reference) : '<span class="text-slate-300">—</span>'}
                      </td>
                      <td class="py-3.5 px-4 text-right font-extrabold text-slate-900 whitespace-nowrap">
                        ${formatCurrency(e.amount, symbol)}
                      </td>
                      <td class="py-3.5 px-5 text-right whitespace-nowrap">
                        <div class="inline-flex items-center gap-1.5">
                          <button data-edit-expense="${e.id}" class="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 transition" title="Edit">
                            ✏️
                          </button>
                          <button data-delete-expense="${e.id}" class="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition" title="Delete">
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr>
                    <td colspan="7" class="py-12 text-center text-slate-400">
                      <div class="text-3xl mb-2">🧾</div>
                      <div class="font-bold text-slate-600 text-sm">No expenses recorded</div>
                      <div class="text-xs text-slate-400 mt-1">Click "Record Expense" to log your first business cost</div>
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>
        `
      })}
    </div>
  `;

  // ── Event Handlers ──

  // Date Preset Buttons
  container.querySelectorAll('#expense-date-presets button[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      activePreset = btn.getAttribute('data-preset');
      if (activePreset === 'custom') {
        const box = document.getElementById('expense-custom-date-box');
        if (box) box.classList.remove('hidden');
      } else {
        renderExpensesComponent(container);
      }
    });
  });

  // Custom Date Apply
  document.getElementById('expense-apply-date-btn')?.addEventListener('click', () => {
    customStartDate = document.getElementById('expense-from-date')?.value || '';
    customEndDate = document.getElementById('expense-to-date')?.value || '';
    renderExpensesComponent(container);
  });

  // Category Filter
  document.getElementById('expense-category-filter')?.addEventListener('change', (e) => {
    filterCategory = e.target.value;
    renderExpensesComponent(container);
  });

  // Search Filter
  const searchInput = document.getElementById('expense-search-input');
  let searchTimeout = null;
  searchInput?.addEventListener('input', (e) => {
    filterSearch = e.target.value;
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      renderExpensesComponent(container);
    }, 250);
  });

  // Record Expense Button
  document.getElementById('record-expense-btn')?.addEventListener('click', () => {
    openExpenseModal(null, container);
  });

  // Export Expenses Button
  document.getElementById('export-expenses-btn')?.addEventListener('click', () => {
    exportExpensesCSV(filtered, symbol);
  });

  // Edit Expense
  container.querySelectorAll('[data-edit-expense]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-expense');
      const exp = (store.expenses || []).find(e => e.id === id);
      if (exp) openExpenseModal(exp, container);
    });
  });

  // Delete Expense
  container.querySelectorAll('[data-delete-expense]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-expense');
      const exp = (store.expenses || []).find(e => e.id === id);
      if (exp && confirm(`Are you sure you want to delete expense "${exp.title}" (${formatCurrency(exp.amount, symbol)})?`)) {
        await store.deleteExpense(id);
        toast.success('Expense deleted');
        renderExpensesComponent(container);
      }
    });
  });
}

function computeDateRange(preset, customStart, customEnd) {
  const now = new Date();
  if (preset === 'today') {
    const today = now.toISOString().slice(0, 10);
    return { from: today, to: today };
  }
  if (preset === 'yesterday') {
    const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return { from: yest, to: yest };
  }
  if (preset === 'week') {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    return { from: weekAgo, to: today };
  }
  if (preset === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    return { from: startOfMonth, to: today };
  }
  if (preset === 'last_month') {
    const startOfLast = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10);
    const endOfLast = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10);
    return { from: startOfLast, to: endOfLast };
  }
  if (preset === 'custom') {
    return { from: customStart, to: customEnd };
  }
  return { from: '', to: '' }; // 'all'
}

function openExpenseModal(expense, parentContainer) {
  const isEdit = !!expense;
  const todayStr = new Date().toISOString().slice(0, 10);

  const categoryOptions = EXPENSE_CATEGORIES.map(c => ({
    value: c.id,
    label: c.label,
  }));

  const paymentOptions = EXPENSE_PAYMENT_METHODS.map(p => ({
    value: p.id,
    label: p.label,
  }));

  const content = `
    <form id="expense-form" class="space-y-4">
      ${BoliInput({
        id: 'exp-title',
        label: 'Expense Title / Description *',
        placeholder: 'e.g. Fresh Milk & Cream restock, Electricity bill',
        value: expense?.title || '',
        required: true,
      })}

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        ${BoliSelect({
          id: 'exp-category',
          label: 'Category *',
          options: categoryOptions,
          selectedValue: expense?.category || 'SUPPLIES',
        })}

        ${BoliInput({
          id: 'exp-amount',
          label: `Amount (${store.settings.currencySymbol || '$'}) *`,
          type: 'number',
          placeholder: '0.00',
          value: expense?.amount !== undefined ? expense.amount : '',
          required: true,
        })}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        ${BoliSelect({
          id: 'exp-payment-method',
          label: 'Payment Method',
          options: paymentOptions,
          selectedValue: expense?.paymentMethod || 'CASH',
        })}

        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Expense Date</label>
          <input
            id="exp-date"
            type="date"
            value="${expense?.date ? new Date(expense.date).toISOString().slice(0, 10) : todayStr}"
            class="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          />
        </div>
      </div>

      ${BoliInput({
        id: 'exp-reference',
        label: 'Receipt / Invoice # / Voucher',
        placeholder: 'e.g. INV-2026-9021',
        value: expense?.reference || '',
      })}

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Additional Notes</label>
        <textarea
          id="exp-notes"
          rows="2"
          placeholder="Vendor contact, warranty, or delivery notes..."
          class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 resize-none"
        >${expense?.notes || ''}</textarea>
      </div>

      <div class="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
        <button type="button" id="cancel-expense-btn" class="h-11 px-5 rounded-xl text-slate-600 hover:bg-slate-100 font-bold text-xs transition">
          Cancel
        </button>
        ${BoliButton({
          id: 'save-expense-submit-btn',
          label: isEdit ? 'Save Changes' : 'Record Expense',
          variant: 'primary',
          className: 'h-11 px-6 font-bold',
        })}
      </div>
    </form>
  `;

  openBoliModal({
    id: 'expense-modal',
    title: isEdit ? 'Edit Expense' : 'Record Business Expense',
    content,
    size: 'lg',
  });

  setTimeout(() => {
    document.getElementById('cancel-expense-btn')?.addEventListener('click', closeBoliModal);

    document.getElementById('expense-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();

      const title = document.getElementById('exp-title')?.value.trim();
      const category = document.getElementById('exp-category')?.value;
      const amount = parseFloat(document.getElementById('exp-amount')?.value);
      const paymentMethod = document.getElementById('exp-payment-method')?.value;
      const dateVal = document.getElementById('exp-date')?.value;
      const reference = document.getElementById('exp-reference')?.value.trim();
      const notes = document.getElementById('exp-notes')?.value.trim();

      if (!title) {
        toast.error('Please enter an expense title');
        return;
      }

      if (isNaN(amount) || amount <= 0) {
        toast.error('Please enter a valid expense amount');
        return;
      }

      const expensePayload = {
        title,
        category,
        amount,
        paymentMethod,
        date: dateVal ? new Date(dateVal + 'T12:00:00').toISOString() : new Date().toISOString(),
        reference,
        notes,
      };

      if (isEdit) {
        await store.updateExpense(expense.id, expensePayload);
        toast.success('Expense updated');
      } else {
        await store.addExpense(expensePayload);
        toast.success('Expense recorded successfully');
      }

      closeBoliModal();
      renderExpensesComponent(parentContainer);
    });
  }, 0);
}

function exportExpensesCSV(expenses, symbol) {
  const shopName = store.settings.shopName || 'BoliFlow Store';
  let csv = '\uFEFF';
  csv += `"${shopName} - Expenses Report"\n`;
  csv += `"Generated On","${new Date().toLocaleString()}"\n`;
  csv += `"Currency","${symbol}"\n\n`;

  csv += `"Date","Title","Category","Payment Method","Reference","Notes","Amount (${symbol})"\n`;

  let total = 0;
  expenses.forEach(e => {
    const amt = parseFloat(e.amount) || 0;
    total += amt;
    const cat = (e.category || 'OTHER').toUpperCase();
    const pm = (e.paymentMethod || 'CASH').toUpperCase();
    const dateStr = e.date ? new Date(e.date).toISOString().slice(0, 10) : '';

    csv += `"${dateStr}","${(e.title || '').replace(/"/g, '""')}","${cat}","${pm}","${(e.reference || '').replace(/"/g, '""')}","${(e.notes || '').replace(/"/g, '""')}","${amt.toFixed(2)}"\n`;
  });

  csv += `\n"TOTAL","","","","","","${total.toFixed(2)}"\n`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `BoliFlow_Expenses_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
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
