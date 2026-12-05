// BoliFlow POS — Settings (Migrated)
// Uses BoliDesign System components.
// Full CRUD for Outlets, Modifier Groups, and Store Settings.

import { store } from '../store.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliInput, BoliSelect } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { getDenominations } from '../../src/modules/pos/cash-count.js';
import { toast } from '../toast.js';
import { api } from '../api-client.js';
import { openPlanChooser } from './billing.js';

function formatCurrency(val, sym = '$') { return `${sym}${Number(val || 0).toFixed(2)}`; }

function formatDenomLabel(val) {
  const n = Number(val || 0);
  if (n >= 1) return String(Math.round(n));
  return (Math.round(n * 100) / 100).toString();
}

const OUTLET_LIMITS = { STANDARD: 1, PRO: 3, ENTERPRISE: null };

function getPlanKey() {
  const tier = String(store.settings.subscriptionTier || '').trim().toUpperCase();
  if (/\bENTERPRISE\b/.test(tier)) return 'ENTERPRISE';
  if (/\bPRO\b/.test(tier)) return 'PRO';
  return 'STANDARD';
}

function getPlanLabel() {
  return { STANDARD: 'Standard', PRO: 'Pro', ENTERPRISE: 'Enterprise' }[getPlanKey()] || 'Standard';
}

function getOutletLimit() {
  return OUTLET_LIMITS[getPlanKey()];
}

function outletLimitReached() {
  const limit = getOutletLimit();
  return limit !== null && (store.outlets || []).length >= limit;
}

function outletPlanNote() {
  const limit = getOutletLimit();
  return limit === null
    ? 'No outlet limit on Enterprise.'
    : `${getPlanLabel()} plan: ${limit} outlet(s) included — upgrade to add more.`;
}

function openUpgradeModal() {
  const limit = getOutletLimit();
  const nextPlan = getPlanKey() === 'STANDARD' ? 'Pro' : 'Enterprise';
  const content = `
    <div class="text-center pt-2 pb-1">
      <div class="text-5xl mb-3">🚀</div>
      <h3 class="text-xl font-black text-slate-900">Upgrade to add more outlets</h3>
      <p class="text-sm text-slate-500 mt-2 leading-relaxed">Your current <b>${getPlanLabel()}</b> plan includes
      <b>${limit === null ? 'unlimited' : limit}</b> outlet(s). Add more locations, priority support and
      higher limits by upgrading to ${nextPlan}.</p>
      <div class="mt-5 rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-left text-xs text-slate-600 space-y-2">
        <div class="flex items-center justify-between font-bold text-slate-800"><span>🏬 Outlets</span><span>Standard: <b>1</b> · Pro: <b>3</b> · Enterprise: <b>Unlimited</b></span></div>
        <div class="flex items-center justify-between font-bold text-slate-800"><span>👥 Team members</span><span>Standard: <b>5</b> · Pro: <b>15</b></span></div>
        <div class="flex items-center justify-between font-bold text-slate-800"><span>📊 Priority Support</span><span>Pro: <b>Included</b></span></div>
      </div>
    </div>
  `;
  const needsEnterprise = getPlanKey() === 'PRO';
  const footer = needsEnterprise
    ? `<div class="flex gap-3">
        ${BoliButton({ id: 'upgrade-cancel-btn', label: 'Maybe later', variant: 'secondary' })}
        <a href="mailto:support@boliflow.com?subject=Enterprise%20plan" class="flex-1 h-10 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs flex items-center justify-center">Contact us</a>
      </div>`
    : `<div class="flex gap-3">
        ${BoliButton({ id: 'upgrade-cancel-btn', label: 'Maybe later', variant: 'secondary' })}
        ${BoliButton({ id: 'upgrade-cta-btn', label: 'Upgrade Plan', variant: 'primary', icon: '🚀' })}
      </div>`;
  openBoliModalWithFooter({ id: 'upgrade-modal', title: 'Plan Upgrade Required', content, footer, size: 'md' });
  setTimeout(() => {
    document.getElementById('upgrade-cancel-btn')?.addEventListener('click', closeBoliModal);
    document.getElementById('upgrade-cta-btn')?.addEventListener('click', async () => {
      if (!api.isOnline()) {
        toast.error('You need an internet connection to request an upgrade');
        return;
      }

      // Prefer Swipe checkout when it is configured.
      try {
        const billing = await api.getBillingConfig();
        if (billing?.enabled) {
          closeBoliModal();
          openPlanChooser({ onPaid: () => location.reload() });
          return;
        }
      } catch {
        // Fall through to the bank-transfer request flow.
      }

      const btn = document.getElementById('upgrade-cta-btn');
      if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Sending…'; }
      try {
        const res = await api.requestUpgrade({
          requestedPlan: 'PRO',
          outletCount: (store.outlets || []).length,
          billingPeriod: 'MONTHLY',
        });
        closeBoliModal();
        openUpgradePaymentModal(res);
      } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '🚀 Upgrade Plan'; }
        toast.error(err.message || 'Failed to send upgrade request. Please try again.');
      }
    });
  }, 0);
}

async function openUpgradePaymentModal(request) {
  let info;
  try {
    info = await api.getUpgradePaymentInfo();
  } catch {
    info = {
      bankAccountName: 'BoliFlow Ltd',
      bankAccountNumber: '',
      priceMonthly: 99,
      currency: 'USD',
      billingPeriod: 'MONTHLY',
    };
  }
  const sym = info.currency === 'USD' ? '$' : (info.currency || '$');
  const content = `
    <form id="upgrade-payment-form" class="space-y-4">
      <div class="rounded-2xl border border-orange-100 bg-orange-50/60 p-4">
        <div class="flex items-center justify-between text-sm font-bold text-slate-800">
          <span>🚀 BoliFlow PRO</span>
          <span class="text-orange-600">${sym}${Number(info.priceMonthly).toFixed(2)} / month</span>
        </div>
        <p class="text-[11px] text-slate-500 mt-1">Billed monthly via bank transfer. Include your payment reference so our team can match your transfer, then upload the receipt.</p>
        <p class="mt-2 inline-block px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tracking-widest">${request.paymentReference}</p>
      </div>
      <div class="rounded-2xl border border-slate-200 p-4 space-y-2">
        <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Transfer to</p>
        <div class="flex justify-between text-sm"><span class="text-slate-500">Bank Account Name</span><span class="font-bold text-slate-800 text-right">${info.bankAccountName}</span></div>
        <div class="flex justify-between text-sm"><span class="text-slate-500">Bank Account Number</span><span class="font-bold text-slate-800 text-right">${info.bankAccountNumber}</span></div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1.5">Upload Bank Transfer Receipt</label>
        <div id="upgrade-receipt-zone" class="relative border-2 border-dashed border-slate-200 hover:border-orange-400 rounded-2xl p-4 text-center cursor-pointer transition">
          <input type="file" id="upgrade-receipt-file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" class="hidden" />
          <div id="upgrade-receipt-placeholder">
            <div class="text-2xl mb-1">🧾</div>
            <p class="text-xs font-semibold text-slate-600">Click to upload proof of bank transfer</p>
            <p class="text-[10px] text-slate-400 mt-0.5">PNG, JPG, WebP or PDF • max 5MB</p>
          </div>
          <div id="upgrade-receipt-preview" class="hidden">
            <div id="upgrade-receipt-preview-img" class="mx-auto w-24 h-24 rounded-xl overflow-hidden border border-slate-200 bg-white"></div>
            <p id="upgrade-receipt-name" class="text-[11px] font-bold text-slate-600 mt-1.5"></p>
            <button type="button" id="upgrade-receipt-remove" class="mt-1 text-[10px] text-red-500 hover:text-red-700 font-bold">Remove</button>
          </div>
          <div id="upgrade-receipt-progress" class="hidden text-xs font-bold text-orange-600">Uploading…</div>
        </div>
      </div>
    </form>
  `;
  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'upgrade-payment-skip', label: "I'll do this later", variant: 'secondary' })}
      ${BoliButton({ id: 'upgrade-payment-submit', label: 'Upload receipt & submit', variant: 'primary', icon: '🧾' })}
    </div>
  `;
  openBoliModalWithFooter({ id: 'upgrade-payment-modal', title: 'Complete Your Plan Upgrade', content, footer, size: 'md' });

  setTimeout(() => {
    let receipt = null;
    const zone = document.getElementById('upgrade-receipt-zone');
    const fileInput = document.getElementById('upgrade-receipt-file');
    zone?.addEventListener('click', () => fileInput?.click());

    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const progress = document.getElementById('upgrade-receipt-progress');
      const placeholder = document.getElementById('upgrade-receipt-placeholder');
      const preview = document.getElementById('upgrade-receipt-preview');
      progress?.classList.remove('hidden');
      placeholder?.classList.add('hidden');
      try {
        const result = await api.uploadImage(file);
        receipt = { receiptUrl: result.url, receiptKey: result.key || null };
        if (document.getElementById('upgrade-receipt-name')) document.getElementById('upgrade-receipt-name').textContent = file.name;
        const imgBox = document.getElementById('upgrade-receipt-preview-img');
        if (imgBox) {
          imgBox.innerHTML = /\.pdf($|\?)/.test(result.url) && !result.url.startsWith('data:')
            ? '<div class="flex items-center justify-center h-full text-3xl">📄</div>'
            : `<img src="${result.url}" class="w-full h-full object-contain" />`;
        }
        preview?.classList.remove('hidden');
        progress?.classList.add('hidden');
      } catch (err) {
        console.warn('[Upgrade] Receipt upload failed:', err);
        toast.error('Receipt upload failed. Please try again.');
        progress?.classList.add('hidden');
        placeholder?.classList.remove('hidden');
      }
    });

    document.getElementById('upgrade-receipt-remove')?.addEventListener('click', (e) => {
      e.stopPropagation();
      receipt = null;
      document.getElementById('upgrade-receipt-preview')?.classList.add('hidden');
      document.getElementById('upgrade-receipt-placeholder')?.classList.remove('hidden');
      if (fileInput) fileInput.value = '';
    });

    document.getElementById('upgrade-payment-skip')?.addEventListener('click', () => {
      closeBoliModal();
      toast.info('You can attach your payment receipt later — your upgrade request stays pending.');
    });

    document.getElementById('upgrade-payment-submit')?.addEventListener('click', async () => {
      const btn = document.getElementById('upgrade-payment-submit');
      if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Sending…'; }
      try {
        if (receipt && receipt.receiptUrl) {
          await api.attachUpgradeReceipt(request.id, receipt);
        }
        closeBoliModal();
        toast.success('Payment proof sent — our team will verify and activate PRO 🚀');
      } catch (err) {
        toast.error(err.message || 'Failed to submit payment proof. Please retry.');
        if (btn) { btn.disabled = false; btn.innerHTML = '🧾 Upload receipt & submit'; }
      }
    });
  }, 0);
}

let settingsTab = 'general';

const PAYMENT_METHOD_META = [
  { id: 'cash', label: 'Cash', icon: '💵', desc: 'Physical cash tendered at the register' },
  { id: 'card', label: 'Card', icon: '💳', desc: 'Card reader / terminal payments' },
  { id: 'qr', label: 'QR Pay', icon: '📱', desc: 'QR code payments (bank QR, Alipay, etc.)' },
  { id: 'bankTransfer', label: 'Bank Transfer', icon: '🏦', desc: 'Bank transfer with reference, notes & date' },
  { id: 'account', label: 'Customer Account (Credit)', icon: '🧾', desc: 'Charge orders to a customer account within their credit limit' },
];

export function renderSettingsComponent(container) {
  const settings = store.settings;
  const outlets = store.outlets || [];
  const modifierGroups = store.modifierGroups || [];
  const activeOutletId = settings.activeOutletId || 'outlet-1';

  const currencyOptions = [
    { value: '$', label: '$ (USD / AUD / CAD)' },
    { value: 'MVR', label: 'MVR (Maldivian Rufiyaa)' },
    { value: '€', label: '€ (Euro)' },
    { value: '£', label: '£ (GBP)' },
    { value: '₹', label: '₹ (INR)' },
    { value: 'AED', label: 'AED (Dirham)' },
  ];

  // ── Outlet Cards ──
  const outletCards = outlets.map(o => `
    <div class="flex items-center justify-between p-4 rounded-2xl border ${o.id === activeOutletId ? 'border-orange-500 bg-orange-50/50' : 'border-slate-200 bg-white'}">
      <div class="flex items-center gap-3.5 min-w-0 flex-1">
        <div class="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center overflow-hidden shrink-0">
          ${o.logo ? `<img src="${o.logo}" alt="${o.name}" class="w-full h-full object-contain p-1" />` : '<span class="text-xl">🏬</span>'}
        </div>
        <div class="flex-1 min-w-0">
          <div class="font-extrabold text-slate-900 text-sm flex items-center gap-2">
            <span class="truncate">${o.name}</span>
            ${o.id === activeOutletId ? BoliBadge({ label: 'ACTIVE', variant: 'primary' }) : ''}
          </div>
          <div class="text-xs text-slate-400 mt-0.5 truncate">${o.address || 'No address'} • Code: ${o.code}</div>
        </div>
      </div>
      <div class="flex items-center gap-2 ml-3 shrink-0">
        <button data-edit-outlet="${o.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition cursor-pointer">Edit</button>
        ${o.id !== activeOutletId
          ? `<button data-delete-outlet="${o.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">Remove</button>`
          : ''
        }
        ${o.id !== activeOutletId
          ? `<button data-switch-outlet="${o.id}" class="h-8 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition cursor-pointer">Switch</button>`
          : '<span class="text-xs font-bold text-emerald-600">✓ Active</span>'
        }
      </div>
    </div>
  `).join('');

  // ── Modifier Group Cards ──
  const modGroupCards = modifierGroups.map(g => {
    const isReq = g.required || Number(g.minSelections) > 0;
    const minSel = Number(g.minSelections) || (isReq ? 1 : 0);
    const maxSel = Number(g.maxSelections) || (g.type === 'single' ? 1 : 99);

    return `
    <div class="p-4 rounded-2xl border border-slate-200 bg-white">
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2">
          <span class="font-extrabold text-slate-900 text-sm">${g.name}</span>
          ${BoliBadge({ label: g.type === 'single' ? 'Single Select' : 'Multi Select', variant: g.type === 'single' ? 'primary' : 'secondary' })}
          ${isReq ? '<span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-red-100 text-red-700">Required</span>' : '<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-500">Optional</span>'}
          <span class="text-[10px] text-slate-400 font-bold">Min: ${minSel} · Max: ${maxSel > 10 ? 'Multi' : maxSel}</span>
        </div>
        <div class="flex items-center gap-2">
          <button data-edit-modgroup="${g.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition cursor-pointer">Edit</button>
          <button data-delete-modgroup="${g.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">Remove</button>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5 mt-2">
        ${(g.options || []).map(opt => `
          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${opt.price > 0 ? 'bg-orange-50 text-orange-700' : 'bg-slate-100 text-slate-600'}">
            ${opt.name}
            ${opt.defaultSelected ? '<span class="text-[9px] text-emerald-600 font-bold">(Default)</span>' : ''}
            ${opt.price > 0 ? `<span class="text-orange-500">+${formatCurrency(opt.price, settings.currencySymbol || '$')}</span>` : ''}
          </span>
        `).join('')}
        ${(!g.options || g.options.length === 0) ? '<span class="text-xs text-slate-400 italic">No options</span>' : ''}
      </div>
    </div>
  `;
  }).join('');

  // ── Cash & Denominations ──
  const denominations = getDenominations(settings);
  const symbol = settings.currencySymbol || '$';

  const tabsHtml = `
    <button data-settings-tab="general" class="shrink-0 h-9 px-3.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${settingsTab === 'general' ? 'bg-slate-900 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}">⚙️ General</button>
    <button data-settings-tab="cash" class="shrink-0 h-9 px-3.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${settingsTab === 'cash' ? 'bg-slate-900 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}">🧮 Cash &amp; Denominations</button>
  `;

  const denomCards = denominations.map(d => {
    const isNote = d.type ? d.type === 'Note' : d.value >= 1;
    return `
      <div class="flex items-center justify-between p-3.5 rounded-2xl border ${d.enabled !== false ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50/60 opacity-70'}">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <div class="w-10 h-10 rounded-xl ${d.enabled !== false ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'} flex items-center justify-center font-black text-sm shrink-0">${d.enabled !== false ? '💵' : '🚫'}</div>
          <div class="min-w-0">
            <div class="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <span class="truncate">${d.label || formatDenomLabel(d.value)}</span>
              ${BoliBadge({ label: `${symbol}${formatDenomLabel(d.value)}`, variant: isNote ? 'primary' : 'neutral' })}
              ${BoliBadge({ label: d.type || (isNote ? 'Note' : 'Coin'), variant: 'neutral' })}
            </div>
            <div class="text-xs text-slate-400 mt-0.5">${d.enabled !== false ? 'Enabled — used when counting register cash' : 'Disabled — skipped when counting cash'}</div>
          </div>
        </div>
        <div class="flex items-center gap-2 ml-3 shrink-0">
          <label class="relative inline-flex items-center cursor-pointer" title="Enable / disable">
            <input type="checkbox" data-toggle-denom="${d.id}" class="sr-only peer" ${d.enabled !== false ? 'checked' : ''} />
            <div class="w-9 h-5 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4 peer-checked:after:border-white"></div>
          </label>
          <button data-edit-denom="${d.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition cursor-pointer">Edit</button>
          <button data-delete-denom="${d.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">Remove</button>
        </div>
      </div>
    `;
  }).join('');

  const denomCard = BoliCard({
    className: 'p-6 space-y-4',
    content: `
      <div class="flex items-center justify-between pb-4 border-b border-slate-100">
        <div>
          <h3 class="text-lg font-bold text-slate-900">🧮 Cash Denominations</h3>
          <p class="text-xs text-slate-400">Set the note &amp; coin values your register counts cash in.</p>
        </div>
        ${BoliButton({ id: 'add-denom-btn', label: 'Add Denomination', variant: 'primary', size: 'sm' })}
      </div>
      <div class="text-[11px] font-bold text-slate-600 bg-orange-50 border border-orange-100 rounded-2xl px-4 py-3">
        💡 When you open the register (Start Shift) or close it (Daily Z-Report), press
        <b>“Count by Denominations”</b> and enter how many of each note/coin you have — the
        counted total is filled in automatically.
      </div>
      <div class="space-y-3" id="denoms-list">${denomCards || '<p class="text-sm text-slate-400">No denominations. Add one to start counting cash.</p>'}</div>
    `
  });

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Settings</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage store outlets, modifier groups, business details, denominations &amp; backup</p>
        </div>
      </div>

      <div class="max-w-3xl min-w-0">
        <!-- TAB NAV -->
        <div class="flex gap-1.5 overflow-x-auto pb-4 -mx-1 px-1">${tabsHtml}</div>

        ${settingsTab === 'general' ? `
        <div class="space-y-6">
        <!-- SUBSCRIPTION BANNER -->
        ${BoliCard({
          className: 'bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-6 text-white shadow-xl',
          content: `
            <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  ${BoliBadge({ label: 'Active Plan', variant: 'primary' })}
                  <h2 class="text-xl font-black">${getPlanLabel()}</h2>
                </div>
                <p class="text-xs text-slate-300 mt-1">Multi-location POS, Kitchen Display, cloud sync & automated reports.</p>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                ${BoliButton({ id: 'billing-plans-btn', label: 'Upgrade / Renew', variant: 'primary', icon: '💳' })}
                ${BoliButton({ id: 'export-json-btn', label: 'Export Snapshot', variant: 'secondary', icon: '💾' })}
                ${BoliButton({ id: 'restore-backup-btn', label: 'Restore Backup', variant: 'secondary', icon: '📥' })}
              </div>
            </div>
          `
        })}

        <!-- OUTLETS MANAGEMENT -->
        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">🏬 Store Outlets</h3>
                <p class="text-xs text-slate-400">${outletPlanNote()}</p>
              </div>
              <div class="flex items-center gap-2">
                ${outletLimitReached() ? BoliBadge({ label: `${store.outlets.length} of ${getOutletLimit()} on ${getPlanLabel()}`, variant: 'warning' }) : ''}
                ${BoliButton({ id: 'add-outlet-btn', label: 'Add Outlet', variant: 'primary', size: 'sm' })}
              </div>
            </div>
            <div class="space-y-3" id="outlets-list">${outletCards || '<p class="text-sm text-slate-400">No outlets configured.</p>'}</div>
          `
        })}

        <!-- MODIFIER GROUPS -->
        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">🎨 Modifier Groups</h3>
                <p class="text-xs text-slate-400">Manage item customizations (Milk, Syrup, Shots, etc.)</p>
              </div>
              ${BoliButton({ id: 'add-modgroup-btn', label: 'Add Group', variant: 'primary', size: 'sm' })}
            </div>
            <div class="space-y-3" id="modgroups-list">${modGroupCards || '<p class="text-sm text-slate-400">No modifier groups configured.</p>'}</div>
          `
        })}

        <!-- TEAM & STAFF MANAGEMENT (CASHIERS & MANAGERS) -->
        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">👥 Team & Cashiers</h3>
                <p class="text-xs text-slate-400">Invite and manage cashiers, kitchen staff, and managers for this store.</p>
              </div>
              ${BoliButton({ id: 'invite-team-btn', label: 'Invite Cashier / Staff', variant: 'primary', size: 'sm', icon: '✉️' })}
            </div>
            <div class="space-y-3" id="team-users-list">
              <div class="p-4 text-center text-xs text-slate-400">Loading team members...</div>
            </div>
          `
        })}

        <!-- BUSINESS PROFILE & RECEIPT -->
        ${BoliCard({
          className: 'p-6 space-y-6',
          content: `
            <h3 class="text-lg font-bold text-slate-900 pb-4 border-b border-slate-100">⚙️ Business Details & Receipt Branding</h3>
            <form id="settings-form" class="space-y-4">
              ${BoliInput({ id: 'set-shop-name', label: 'Business / Shop Name', value: settings.shopName })}

              <!-- Store & Receipt Logo -->
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Store / Default Receipt Logo</label>
                <div class="flex items-center gap-3">
                  <div id="shop-logo-preview-box" class="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                    ${settings.shopLogo ? `<img id="shop-logo-img" src="${settings.shopLogo}" class="w-full h-full object-contain p-1" />` : '<span id="shop-logo-placeholder" class="text-xs text-slate-400 font-bold">No Logo</span>'}
                  </div>
                  <div class="flex-1 space-y-1.5">
                    <input id="set-shop-logo" type="text" value="${settings.shopLogo || ''}" placeholder="Image URL (https://... or upload below)"
                      class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
                    <div class="flex items-center gap-2">
                      <label class="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer transition">
                        📁 Upload Logo Image
                        <input id="upload-shop-logo-file" type="file" accept="image/*" class="hidden" />
                      </label>
                      <span class="text-[11px] text-slate-400">Prints at the top of receipts</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                ${BoliSelect({ id: 'set-currency', label: 'Currency', options: currencyOptions, selectedValue: settings.currencySymbol })}
              </div>
              ${BoliInput({ id: 'set-address', label: 'Address', value: settings.shopAddress })}
              ${BoliInput({ id: 'set-phone', label: 'Phone', value: settings.shopPhone })}
              ${BoliInput({ id: 'set-receipt-header', label: 'Receipt Header Note', value: settings.receiptHeader })}
              ${BoliInput({ id: 'set-footer', label: 'Receipt Footer Note', value: settings.receiptFooter })}
              <div class="pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2">
                  ${BoliButton({ id: 'reset-sample-data-btn', label: 'Reset Demo Data', variant: 'danger', size: 'sm' })}
                  ${BoliButton({ id: 'footer-restore-backup-btn', label: '📥 Restore Snapshot', variant: 'secondary', size: 'sm' })}
                </div>
                ${BoliButton({ id: 'save-settings-btn', label: 'Save Settings', variant: 'primary', className: 'h-12 px-8' })}
              </div>
            </form>
          `
        })}

        <!-- TAX & SERVICE CHARGE -->
        ${BoliCard({
          className: 'p-6 space-y-6',
          content: `
            <div>
              <h3 class="text-lg font-bold text-slate-900 pb-1">💱 Tax & Service Charge</h3>
              <p class="text-xs text-slate-400">Enable or disable taxes and service charges, and set their rates.</p>
            </div>

            <!-- TAX -->
            <div class="space-y-3">
              <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5">
                <div>
                  <div class="text-sm font-bold text-slate-800">Charge Sales Tax / GST</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">Applies tax to the discounted subtotal of every order</div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" id="set-tax-enabled" class="sr-only peer" ${settings.taxEnabled !== false ? 'checked' : ''} />
                  <div class="w-11 h-6 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 peer-checked:after:border-white"></div>
                </label>
              </div>
              <div id="tax-rate-wrap" class="space-y-4 ${settings.taxEnabled !== false ? '' : 'opacity-40 pointer-events-none select-none'}">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  ${BoliInput({ id: 'set-tax-label', label: 'Tax Label', placeholder: 'e.g. GST, VAT, Sales Tax', value: settings.taxLabel || 'GST' })}
                  ${BoliInput({ id: 'set-tax-rate', label: 'Tax Percentage (%)', type: 'number', placeholder: '6', value: settings.taxRate !== undefined ? settings.taxRate : 6 })}
                </div>
                <div>
                  ${BoliInput({ id: 'set-tin-number', label: 'Taxpayer Identification Number (TIN / Tax ID)', placeholder: 'e.g. 1029384756', value: settings.tinNumber || '' })}
                  <p class="text-[11px] text-slate-400 mt-1">Printed on receipts and closing Z-reports for tax authority compliance.</p>
                </div>
              </div>
            </div>

            <!-- SERVICE CHARGE -->
            <div class="space-y-3 pt-3 border-t border-slate-100">
              <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5">
                <div>
                  <div class="text-sm font-bold text-slate-800">Charge Service Charge</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">Applies a service charge fee to every order subtotal</div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" id="set-service-charge-enabled" class="sr-only peer" ${settings.serviceChargeEnabled === true ? 'checked' : ''} />
                  <div class="w-11 h-6 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 peer-checked:after:border-white"></div>
                </label>
              </div>
              <div id="service-rate-wrap" class="space-y-1 ${settings.serviceChargeEnabled === true ? '' : 'opacity-40 pointer-events-none select-none'}">
                ${BoliInput({ id: 'set-service-charge-rate', label: 'Service Charge Percentage (%)', type: 'number', placeholder: '10', value: settings.serviceChargeRate !== undefined ? settings.serviceChargeRate : 0 })}
                <p class="text-[11px] text-slate-400 mt-1">Calculated as a percentage of the subtotal before tax.</p>
              </div>
            </div>
          `
        })}

        ${BoliCard({
          title: '💳 Payment Methods & Customer Credit',
          subtitle: 'Enable the tender types your store accepts. Customer Account charges are tracked against each customer\u2019s credit limit.',
          content: `
            <div class="space-y-2.5">
              ${(() => {
                const pm = settings.paymentMethods || {};
                return PAYMENT_METHOD_META.map(m => {
                  const on = pm[m.id] !== false;
                  return `
                    <div class="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3">
                      <div class="min-w-0">
                        <div class="text-sm font-bold text-slate-800">${m.icon} ${m.label}</div>
                        <div class="text-[11px] text-slate-400 mt-0.5">${m.desc}</div>
                      </div>
                      <label class="relative inline-flex items-center cursor-pointer shrink-0">
                        <input type="checkbox" id="set-pm-${m.id}" class="sr-only peer" ${on ? 'checked' : ''} />
                        <div class="w-11 h-6 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 peer-checked:after:border-white"></div>
                      </label>
                    </div>
                  `;
                }).join('');
              })()}
            </div>
            <div id="credit-limit-wrap" class="mt-5 ${(settings.paymentMethods || {}).account !== false ? '' : 'opacity-40 pointer-events-none select-none'}">
              ${BoliInput({ id: 'set-global-credit-limit', label: 'Global Credit Limit (per customer)', type: 'number', value: settings.globalCreditLimit || 0 })}
              <p class="text-[11px] text-slate-400 mt-1">Default credit limit for new customers — used when a customer has no individual limit set. Enter 0 for unlimited.</p>
            </div>
          `
        })}

        <!-- MULTI-CURRENCY & FOREIGN EXCHANGE (FX) -->
        ${BoliCard({
          className: 'p-6 space-y-4',
          content: `
            <div class="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">💱 Multi-Currency &amp; Foreign Exchange (FX)</h3>
                <p class="text-xs text-slate-400">Accept foreign cash tenders (e.g. USD, EUR) with live conversion and change calculation.</p>
              </div>
            </div>

            <div class="space-y-4">
              <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5">
                <div>
                  <div class="text-sm font-bold text-slate-800">Enable Foreign Currency Acceptance</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">Allows cashiers to tender payments in secondary currency at checkout</div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" id="set-fx-enabled" class="sr-only peer" ${settings.fxEnabled !== false ? 'checked' : ''} />
                  <div class="w-11 h-6 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 peer-checked:after:border-white"></div>
                </label>
              </div>

              <div id="fx-settings-wrap" class="grid grid-cols-1 sm:grid-cols-3 gap-4 ${settings.fxEnabled !== false ? '' : 'opacity-40 pointer-events-none select-none'}">
                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Secondary Currency Code</label>
                  <input
                    type="text"
                    id="set-fx-currency-code"
                    value="${settings.secondaryCurrencyCode || 'USD'}"
                    placeholder="e.g. USD, EUR"
                    class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30 uppercase"
                  />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Currency Symbol</label>
                  <input
                    type="text"
                    id="set-fx-currency-symbol"
                    value="${settings.secondaryCurrencySymbol || '$'}"
                    placeholder="e.g. $, €, £"
                    class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                  />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Exchange Rate (Units per 1 Base)</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    id="set-fx-currency-rate"
                    value="${settings.secondaryCurrencyRate || 1.08}"
                    placeholder="e.g. 15.42 or 1.08"
                    class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                  />
                </div>
              </div>

              <div class="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-amber-900 font-medium">
                💡 <strong>Conversion Formula:</strong> 1 ${settings.secondaryCurrencyCode || 'USD'} = ${settings.secondaryCurrencyRate || 1.08} ${settings.currencySymbol || '$'}. When guests pay with ${settings.secondaryCurrencyCode || 'USD'}, the register automatically calculates foreign tender equivalent and dual-currency change.
              </div>
            </div>
          `
        })}

        <!-- PROMOTIONS & HAPPY HOUR SPECIALS -->
        ${BoliCard({
          className: 'p-6 space-y-6',
          content: `
            <div class="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">🍻 Promotions & Automated Happy Hour</h3>
                <p class="text-xs text-slate-400">Automate time-based specials and manage promotional voucher codes.</p>
              </div>
            </div>

            <!-- HAPPY HOUR SECTION -->
            <div class="space-y-4">
              <div class="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5">
                <div>
                  <div class="text-sm font-bold text-slate-800">Enable Automated Happy Hour</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">Automatically applies a store-wide discount during designated hours of the day</div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" id="set-happy-hour-enabled" class="sr-only peer" ${settings.happyHourEnabled === true ? 'checked' : ''} />
                  <div class="w-11 h-6 bg-slate-200 peer-checked:bg-orange-500 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border after:border-slate-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 peer-checked:after:border-white"></div>
                </label>
              </div>

              <div id="happy-hour-wrap" class="grid grid-cols-1 sm:grid-cols-3 gap-4 ${settings.happyHourEnabled === true ? '' : 'opacity-40 pointer-events-none select-none'}">
                ${BoliInput({ id: 'set-happy-hour-discount', label: 'Discount Rate (%)', type: 'number', placeholder: '15', value: settings.happyHourDiscount !== undefined ? settings.happyHourDiscount : 15 })}
                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Start Time</label>
                  <input type="time" id="set-happy-hour-start" value="${settings.happyHourStart || '16:00'}" class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">End Time</label>
                  <input type="time" id="set-happy-hour-end" value="${settings.happyHourEnd || '18:00'}" class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
                </div>
              </div>
            </div>

            <!-- PROMO CODES / COUPONS SECTION -->
            <div class="space-y-4 pt-4 border-t border-slate-100">
              <div class="flex items-center justify-between">
                <div>
                  <h4 class="text-sm font-bold text-slate-900">🏷️ Promotional Voucher / Coupon Codes</h4>
                  <p class="text-xs text-slate-400 mt-0.5">Cashiers can apply these codes during checkout</p>
                </div>
                ${BoliButton({ id: 'add-promo-code-btn', label: 'Add Promo Code', variant: 'primary', size: 'sm', icon: '＋' })}
              </div>

              <div class="space-y-2.5">
                ${(settings.promoCodes || []).map(p => `
                  <div class="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black text-sm shrink-0">🏷️</div>
                      <div class="min-w-0">
                        <div class="flex items-center gap-2">
                          <span class="font-extrabold text-sm text-slate-900 tracking-wider">${escapeHtml(p.code)}</span>
                          <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                            ${p.discountType === 'percent' ? `${p.discountValue}% OFF` : `${symbol}${Number(p.discountValue).toFixed(2)} OFF`}
                          </span>
                        </div>
                        <div class="text-[11px] text-slate-400 mt-0.5">
                          ${p.minOrder > 0 ? `Min order ${symbol}${Number(p.minOrder).toFixed(2)}` : 'No minimum order required'}
                        </div>
                      </div>
                    </div>
                    <button data-delete-promo="${p.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">Remove</button>
                  </div>
                `).join('')}
                ${(!settings.promoCodes || settings.promoCodes.length === 0) ? `
                  <div class="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                    No promo codes configured. Add codes like WELCOME10 or VIP20.
                  </div>
                ` : ''}
              </div>
            </div>
          `
        })}

        <div class="flex items-center justify-end gap-3 pt-2">
          ${BoliButton({ id: 'save-settings-btn-bottom', label: 'Save All Settings', variant: 'primary', className: 'h-12 px-8 font-bold' })}
        </div>
        </div>
        ` : ''}

        ${settingsTab === 'cash' ? `
        <div class="space-y-6">
          ${denomCard}
        </div>
        ` : ''}
      </div>
    </div>
  `;

  // ── Event Handlers ──

  // Store Logo Upload File handler
  const logoFileInput = document.getElementById('upload-shop-logo-file');
  const logoUrlInput = document.getElementById('set-shop-logo');
  const logoPreviewBox = document.getElementById('shop-logo-preview-box');

  logoFileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (re) => {
        const dataUrl = re.target.result;
        if (logoUrlInput) logoUrlInput.value = dataUrl;
        if (logoPreviewBox) {
          logoPreviewBox.innerHTML = `<img id="shop-logo-img" src="${dataUrl}" class="w-full h-full object-contain p-1" />`;
        }
      };
      reader.readAsDataURL(file);
    }
  });

  logoUrlInput?.addEventListener('input', (e) => {
    const url = e.target.value.trim();
    if (logoPreviewBox) {
      logoPreviewBox.innerHTML = url
        ? `<img id="shop-logo-img" src="${url}" class="w-full h-full object-contain p-1" onerror="this.parentElement.innerHTML='<span class=\\'text-xs text-red-400\\'>Invalid</span>'" />`
        : '<span class="text-xs text-slate-400 font-bold">No Logo</span>';
    }
  });

  // Outlet: Switch
  outlets.forEach(o => {
    document.querySelector(`[data-switch-outlet="${o.id}"]`)?.addEventListener('click', () => {
      store.setActiveOutlet(o.id);
      bus.emit(EVENTS.OUTLET_CHANGED, { outletId: o.id });
      toast.success(`Switched to ${o.name}`);
      renderSettingsComponent(container);
    });
  });

  // Outlet: Add
  document.getElementById('add-outlet-btn')?.addEventListener('click', () => {
    if (outletLimitReached()) {
      openUpgradeModal();
      return;
    }
    openOutletModal(null, container);
  });

  // Outlet: Edit
  container.querySelectorAll('[data-edit-outlet]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-outlet');
      const outlet = store.outlets.find(o => o.id === id);
      if (outlet) openOutletModal(outlet, container);
    });
  });

  // Outlet: Delete
  container.querySelectorAll('[data-delete-outlet]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-outlet');
      const outlet = store.outlets.find(o => o.id === id);
      if (outlet && confirm(`Remove outlet "${outlet.name}"?`)) {
        store.removeOutlet(id);
        toast.success('Outlet removed');
        renderSettingsComponent(container);
      }
    });
  });

  // Modifier Group: Add
  document.getElementById('add-modgroup-btn')?.addEventListener('click', () => openModifierGroupModal(null, container));

  // Modifier Group: Edit
  container.querySelectorAll('[data-edit-modgroup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-modgroup');
      const group = store.modifierGroups.find(g => g.id === id);
      if (group) openModifierGroupModal(group, container);
    });
  });

  // Modifier Group: Delete
  container.querySelectorAll('[data-delete-modgroup]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-modgroup');
      const group = store.modifierGroups.find(g => g.id === id);
      if (group && confirm(`Remove modifier group "${group.name}"?`)) {
        store.removeModifierGroup(id);
        toast.success('Modifier group removed');
        renderSettingsComponent(container);
      }
    });
  });

  // Quick-add binding helper for the toggle switches
  const bindToggle = (checkboxId, wrapId) => {
    const cb = document.getElementById(checkboxId);
    const wrap = document.getElementById(wrapId);
    if (!cb || !wrap) return;
    cb.addEventListener('change', () => {
      const off = !cb.checked;
      wrap.classList.toggle('opacity-40', off);
      wrap.classList.toggle('pointer-events-none', off);
      wrap.classList.toggle('select-none', off);
    });
  };
  bindToggle('set-tax-enabled', 'tax-rate-wrap');
  bindToggle('set-service-charge-enabled', 'service-rate-wrap');
  bindToggle('set-pm-account', 'credit-limit-wrap');
  bindToggle('set-happy-hour-enabled', 'happy-hour-wrap');

  // Settings save handler
  const saveAllSettings = async () => {
    const paymentMethods = PAYMENT_METHOD_META.reduce((acc, m) => {
      const cb = document.getElementById(`set-pm-${m.id}`);
      acc[m.id] = cb ? cb.checked : (settings.paymentMethods || {})[m.id] !== false;
      return acc;
    }, {});
    const settingsData = {
      shopName: document.getElementById('set-shop-name')?.value || settings.shopName || '',
      shopLogo: document.getElementById('set-shop-logo')?.value || '',
      taxEnabled: document.getElementById('set-tax-enabled')?.checked !== false,
      taxLabel: document.getElementById('set-tax-label')?.value?.trim() || 'GST',
      taxRate: parseFloat(document.getElementById('set-tax-rate')?.value) || 0,
      tinNumber: document.getElementById('set-tin-number')?.value?.trim() || '',
      serviceChargeEnabled: document.getElementById('set-service-charge-enabled')?.checked === true,
      serviceChargeRate: parseFloat(document.getElementById('set-service-charge-rate')?.value) || 0,
      currencySymbol: document.getElementById('set-currency')?.value || settings.currencySymbol || '$',
      shopAddress: document.getElementById('set-address')?.value || '',
      shopPhone: document.getElementById('set-phone')?.value || '',
      receiptHeader: document.getElementById('set-receipt-header')?.value || '',
      receiptFooter: document.getElementById('set-footer')?.value || '',
      paymentMethods,
      globalCreditLimit: parseFloat(document.getElementById('set-global-credit-limit')?.value) || 0,
      happyHourEnabled: document.getElementById('set-happy-hour-enabled')?.checked === true,
      happyHourDiscount: parseFloat(document.getElementById('set-happy-hour-discount')?.value) || 15,
      happyHourStart: document.getElementById('set-happy-hour-start')?.value || '16:00',
      happyHourEnd: document.getElementById('set-happy-hour-end')?.value || '18:00',
      fxEnabled: document.getElementById('set-fx-enabled') ? document.getElementById('set-fx-enabled').checked : settings.fxEnabled !== false,
      secondaryCurrencyCode: document.getElementById('set-fx-currency-code')?.value.trim().toUpperCase() || settings.secondaryCurrencyCode || 'USD',
      secondaryCurrencySymbol: document.getElementById('set-fx-currency-symbol')?.value.trim() || settings.secondaryCurrencySymbol || '$',
      secondaryCurrencyRate: parseFloat(document.getElementById('set-fx-currency-rate')?.value) || settings.secondaryCurrencyRate || 1.08,
    };
    store.updateSettings(settingsData);
    bus.emit(EVENTS.SETTINGS_CHANGED);
    if (api.getToken() && api.isOnline()) {
      try { await api.updateStoreSettings(settingsData); toast.success('Settings saved & synced'); } catch { toast.warning('Saved locally, server sync failed'); }
    } else {
      toast.success('Settings saved');
    }
  };

  document.getElementById('set-fx-enabled')?.addEventListener('change', (e) => {
    const wrap = document.getElementById('fx-settings-wrap');
    if (wrap) {
      if (e.target.checked) wrap.classList.remove('opacity-40', 'pointer-events-none', 'select-none');
      else wrap.classList.add('opacity-40', 'pointer-events-none', 'select-none');
    }
  });

  // Settings form save (top save button / form submit)
  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveAllSettings();
  });

  // Settings bottom save button
  document.getElementById('save-settings-btn-bottom')?.addEventListener('click', async () => {
    await saveAllSettings();
  });

  // Export Complete Enterprise Snapshot
  document.getElementById('billing-plans-btn')?.addEventListener('click', () => {
    openPlanChooser({ onPaid: () => location.reload() });
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const snapshot = store.createSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); 
    a.href = url; 
    a.download = `POSlite_Enterprise_Snapshot_${new Date().toISOString().slice(0, 10)}.json`; 
    a.click();
    toast.success('Complete enterprise snapshot exported!');
  });

  // Restore Snapshot / Backup Modal
  const handleRestore = () => openRestoreBackupModal(container);
  document.getElementById('restore-backup-btn')?.addEventListener('click', handleRestore);
  document.getElementById('footer-restore-backup-btn')?.addEventListener('click', handleRestore);

  // Reset
  document.getElementById('reset-sample-data-btn')?.addEventListener('click', () => {
    if (confirm('Reset all data to original demo catalog? This cannot be undone.')) {
      store.resetToSampleData(); location.reload();
    }
  });

  // Settings tab nav
  container.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      settingsTab = btn.getAttribute('data-settings-tab');
      renderSettingsComponent(container);
    });
  });

  // Denomination: Add
  document.getElementById('add-denom-btn')?.addEventListener('click', () => openDenominationModal(null, container));

  // Denomination: Edit
  container.querySelectorAll('[data-edit-denom]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-denom');
      const denom = getDenominations(store.settings).find(d => d.id === id);
      if (denom) openDenominationModal(denom, container);
    });
  });

  // Denomination: Toggle enabled
  container.querySelectorAll('[data-toggle-denom]').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.getAttribute('data-toggle-denom');
      const list = getDenominations(store.settings).map(d => d.id === id ? { ...d, enabled: cb.checked } : d);
      store.updateSettings({ denominations: list });
      toast.success(cb.checked ? 'Denomination enabled' : 'Denomination disabled');
    });
  });

  // Denomination: Delete
  container.querySelectorAll('[data-delete-denom]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-denom');
      const denom = getDenominations(store.settings).find(d => d.id === id);
      if (denom && confirm(`Remove "${denom.label || formatDenomLabel(denom.value)}"?`)) {
        store.updateSettings({ denominations: getDenominations(store.settings).filter(d => d.id !== id) });
        toast.success('Denomination removed');
      }
    });
  });

  // Team: Invite Team Member
  document.getElementById('invite-team-btn')?.addEventListener('click', () => openInviteUserModal(container));

  // Promo code: Add
  document.getElementById('add-promo-code-btn')?.addEventListener('click', () => openAddPromoCodeModal(container));

  // Promo code: Delete
  container.querySelectorAll('[data-delete-promo]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-promo');
      const promo = (store.settings.promoCodes || []).find(p => p.id === id);
      if (promo && confirm(`Remove promo code "${promo.code}"?`)) {
        const updated = (store.settings.promoCodes || []).filter(p => p.id !== id);
        store.updateSettings({ promoCodes: updated });
        toast.success(`Promo code "${promo.code}" removed`);
        renderSettingsComponent(container);
      }
    });
  });

  // Team: Load users list
  const loadTeamUsers = async () => {
    const listEl = document.getElementById('team-users-list');
    if (!listEl) return;
    try {
      const users = await api.getUsers();
      if (!users || users.length === 0) {
        listEl.innerHTML = '<p class="text-sm text-slate-400 p-2">No team members found.</p>';
        return;
      }
      listEl.innerHTML = users.map(u => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 bg-white">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl ${u.role === 'OWNER' || u.role === 'SUPER_ADMIN' ? 'bg-orange-500 text-white' : u.role === 'MANAGER' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'} flex items-center justify-center font-black text-xs shrink-0">
              ${(u.name || u.email || 'U')[0].toUpperCase()}
            </div>
            <div>
              <div class="font-extrabold text-slate-900 text-xs flex items-center gap-2">
                <span>${u.name || 'Team Member'}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${u.role === 'OWNER' || u.role === 'SUPER_ADMIN' ? 'bg-orange-100 text-orange-700' : u.role === 'MANAGER' ? 'bg-slate-100 text-slate-800' : 'bg-blue-50 text-blue-700'}">${u.role}</span>
                ${u.hasPin ? '<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-black">🔑 PIN Active</span>' : '<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold">No PIN</span>'}
                ${u.active === false ? '<span class="text-[10px] text-red-500 font-bold">(Inactive)</span>' : ''}
              </div>
              <div class="text-[11px] text-slate-400 mt-0.5">${u.email}</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button data-set-user-pin="${u.id}" data-user-name="${u.name || 'Staff'}" class="h-8 px-2.5 rounded-xl text-xs font-bold text-slate-700 border border-slate-200 hover:bg-slate-50 transition cursor-pointer" title="Set 4-digit PIN for quick cashier switching">
              🔑 Set PIN
            </button>
            ${u.active !== false && u.role !== 'OWNER' && u.role !== 'SUPER_ADMIN' ? `
              <button data-deactivate-user="${u.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">
                Deactivate
              </button>
            ` : ''}
          </div>
        </div>
      `).join('');

      // Wire set PIN buttons
      listEl.querySelectorAll('[data-set-user-pin]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const uid = btn.getAttribute('data-set-user-pin');
          const name = btn.getAttribute('data-user-name');
          const pin = prompt(`Enter a new 4-digit numeric PIN for ${name}:`);
          if (pin === null) return;
          if (!/^\d{4}$/.test(pin.trim())) {
            toast.error('PIN must be exactly 4 digits (e.g. 1234).');
            return;
          }
          try {
            await api.setUserPin(uid, pin.trim());
            toast.success(`4-digit counter PIN set for ${name}`);
            loadTeamUsers();
          } catch (err) {
            toast.error(err.message || 'Failed to update PIN');
          }
        });
      });

      // Wire deactivate buttons
      listEl.querySelectorAll('[data-deactivate-user]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const uid = btn.getAttribute('data-deactivate-user');
          if (confirm('Deactivate this team member account?')) {
            try {
              await api.deactivateUser(uid);
              toast.success('Team member deactivated');
              loadTeamUsers();
            } catch (err) {
              toast.error(err.message || 'Failed to deactivate user');
            }
          }
        });
      });
    } catch {
      listEl.innerHTML = '<p class="text-xs text-slate-400 p-2">Team list available when online.</p>';
    }
  };

  loadTeamUsers();
}

// ── Invite Team Member Modal ──

function openInviteUserModal(container) {
  const content = `
    <form id="invite-user-form" class="space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1.5">Staff Full Name</label>
        <input id="inv-name" type="text" placeholder="Jane Doe" required
          class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1.5">Staff Email Address</label>
        <input id="inv-email" type="email" placeholder="cashier@yourcafe.com" required
          class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1.5">Staff Role & Permissions</label>
        <select id="inv-role" class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition cursor-pointer">
          <option value="CASHIER" selected>🛒 Cashier (Takes orders, registers sales, prints receipts)</option>
          <option value="KITCHEN">🍳 Kitchen Staff (Views live KDS orders & kitchen display)</option>
          <option value="MANAGER">👔 Store Manager (Full POS, inventory & sales reports)</option>
        </select>
      </div>
      <div id="inv-result-link" class="hidden p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 break-all"></div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-invite-modal', label: 'Close', variant: 'secondary' })}
      ${BoliButton({ id: 'send-invite-modal-btn', label: 'Send Invite Email →', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'invite-user-modal',
    title: 'Invite New Cashier / Staff',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-invite-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('send-invite-modal-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('inv-name').value.trim();
      const email = document.getElementById('inv-email').value.trim();
      const role = document.getElementById('inv-role').value;
      const btn = document.getElementById('send-invite-modal-btn');
      const linkEl = document.getElementById('inv-result-link');

      if (!name || !email) {
        toast.error('Please enter name and email');
        return;
      }

      btn.textContent = 'Sending invite...';
      btn.disabled = true;

      try {
        const res = await api.invite(email, role, name);
        toast.success(`Invite sent to ${email}! 🎉`);
        if (linkEl && res?.inviteUrl) {
          linkEl.innerHTML = `<strong>Direct Invite URL:</strong><br><a href="${res.inviteUrl}" target="_blank" class="underline text-emerald-700">${res.inviteUrl}</a>`;
          linkEl.classList.remove('hidden');
        } else {
          closeBoliModal();
        }
        renderSettingsComponent(container);
      } catch (err) {
        toast.error(err.message || 'Failed to send invite');
        btn.textContent = 'Send Invite Email →';
        btn.disabled = false;
      }
    });
  }, 0);
}

// ── Outlet Modal ──

function openOutletModal(outlet, container) {
  const isEdit = !!outlet;
  const content = `
    <form id="outlet-form" class="space-y-4">
      ${BoliInput({ id: 'outlet-name', label: 'Outlet Name', value: outlet?.name || '', placeholder: 'e.g. BoliFlow Downtown', required: true })}
      
      <!-- Outlet Logo -->
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1.5">Outlet Receipt & Screen Logo</label>
        <div class="flex items-center gap-3">
          <div id="outlet-logo-preview-box" class="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            ${outlet?.logo ? `<img id="outlet-logo-img" src="${outlet.logo}" class="w-full h-full object-contain p-1" />` : '<span id="outlet-logo-placeholder" class="text-xs text-slate-400 font-bold">No Logo</span>'}
          </div>
          <div class="flex-1 space-y-1.5">
            <input id="outlet-logo-url" type="text" value="${outlet?.logo || ''}" placeholder="Image URL (https://... or upload below)"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
            <div class="flex items-center gap-2">
              <label class="px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer transition">
                📁 Upload File
                <input id="upload-outlet-logo-file" type="file" accept="image/*" class="hidden" />
              </label>
              <span class="text-[10px] text-slate-400">Overrides global store logo for this outlet</span>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'outlet-code', label: 'Outlet Code', value: outlet?.code || '', placeholder: 'e.g. BF-01', required: true })}
        ${BoliSelect({ id: 'outlet-status', label: 'Status', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }], selectedValue: outlet?.status || 'ACTIVE' })}
      </div>
      ${BoliInput({ id: 'outlet-phone', label: 'Outlet Phone', value: outlet?.phone || '', placeholder: '+1 555-0199' })}
      ${BoliInput({ id: 'outlet-address', label: 'Address', value: outlet?.address || '', placeholder: 'Full address...' })}
      <div class="pt-3 border-t border-slate-100">
        <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Bank / Transfer Details (shown on receipts &amp; statements)</p>
        ${BoliInput({ id: 'outlet-bank-account-name', label: 'Bank Account Name', value: outlet?.bankAccountName || '', placeholder: 'e.g. BoliFlow Downtown Bank' })}
        ${BoliInput({ id: 'outlet-bank-account-number', label: 'Bank Account Number', value: outlet?.bankAccountNumber || '', placeholder: 'e.g. 1234 5678 9012' })}
      </div>
    </form>
  `;
  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-outlet-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'save-outlet-modal', label: isEdit ? 'Save Changes' : 'Add Outlet', variant: 'primary', className: 'flex-1' })}
    </div>
  `;
  openBoliModalWithFooter({ id: 'outlet-modal', title: isEdit ? 'Edit Outlet' : 'Add New Outlet', content, footer, size: 'md' });

  setTimeout(() => {
    const fileInput = document.getElementById('upload-outlet-logo-file');
    const urlInput = document.getElementById('outlet-logo-url');
    const previewBox = document.getElementById('outlet-logo-preview-box');

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (re) => {
          const dataUrl = re.target.result;
          if (urlInput) urlInput.value = dataUrl;
          if (previewBox) {
            previewBox.innerHTML = `<img id="outlet-logo-img" src="${dataUrl}" class="w-full h-full object-contain p-1" />`;
          }
        };
        reader.readAsDataURL(file);
      }
    });

    urlInput?.addEventListener('input', (e) => {
      const url = e.target.value.trim();
      if (previewBox) {
        previewBox.innerHTML = url
          ? `<img id="outlet-logo-img" src="${url}" class="w-full h-full object-contain p-1" onerror="this.parentElement.innerHTML='<span class=\\'text-xs text-red-400\\'>Invalid</span>'" />`
          : '<span class="text-xs text-slate-400 font-bold">No Logo</span>';
      }
    });

    document.getElementById('cancel-outlet-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('save-outlet-modal')?.addEventListener('click', () => {
      const name = document.getElementById('outlet-name').value.trim();
      const code = document.getElementById('outlet-code').value.trim();
      const status = document.getElementById('outlet-status').value;
      const address = document.getElementById('outlet-address').value.trim();
      const phone = document.getElementById('outlet-phone').value.trim();
      const logo = document.getElementById('outlet-logo-url')?.value.trim() || '';
      const bankAccountName = document.getElementById('outlet-bank-account-name')?.value.trim() || '';
      const bankAccountNumber = document.getElementById('outlet-bank-account-number')?.value.trim() || '';

      if (!name || !code) { toast.error('Name and code are required'); return; }
      if (isEdit) {
        store.updateOutlet(outlet.id, { name, code, status, address, phone, logo, bankAccountName, bankAccountNumber });
        toast.success('Outlet updated');
      } else {
        store.addOutlet({ name, code, status, address, phone, logo, bankAccountName, bankAccountNumber });
        toast.success('Outlet added');
      }
      closeBoliModal();
      renderSettingsComponent(container);
    });
  }, 0);
}

// ── Modifier Group Modal ──

function openModifierGroupModal(group, container) {
  const isEdit = !!group;
  const options = group ? [...group.options] : [];
  const sym = store.settings.currencySymbol || '$';
  const isReq = group ? (group.required || Number(group.minSelections) > 0) : false;
  const minSel = group ? (Number(group.minSelections) || (isReq ? 1 : 0)) : 1;
  const maxSel = group ? (Number(group.maxSelections) || (group.type === 'single' ? 1 : 3)) : 1;

  function renderContent() {
    const optionRows = options.map((opt, idx) => `
      <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
        <input data-opt-idx="${idx}" class="opt-name flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold focus:border-orange-500 focus:outline-none" value="${opt.name}" placeholder="Option name" />
        <input data-opt-idx="${idx}" class="opt-price w-20 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-right focus:border-orange-500 focus:outline-none" type="number" step="0.01" min="0" value="${opt.price}" placeholder="0" />
        <span class="text-[10px] font-bold text-slate-400">${sym}</span>
        <label class="flex items-center gap-1 text-[11px] font-bold text-slate-500 cursor-pointer pl-1 shrink-0">
          <input type="checkbox" data-opt-default="${idx}" ${opt.defaultSelected ? 'checked' : ''} class="rounded text-orange-500 focus:ring-orange-500" />
          <span>Default</span>
        </label>
        <button type="button" data-remove-opt="${idx}" class="h-8 w-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-sm font-bold transition cursor-pointer">✕</button>
      </div>
    `).join('');

    const content = `
      <form id="modgroup-form" class="space-y-4">
        ${BoliInput({ id: 'modgroup-name', label: 'Group Name', value: group?.name || '', placeholder: 'e.g. Milk Choice, Temperature, Toppings', required: true })}
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5">Selection Type</label>
          <div class="flex gap-3">
            <label class="flex items-center gap-2 cursor-pointer p-3 rounded-xl border ${(group?.type || 'single') === 'single' ? 'border-orange-500 bg-orange-50' : 'border-slate-200'} flex-1">
              <input type="radio" name="modgroup-type" value="single" ${(group?.type || 'single') === 'single' ? 'checked' : ''} class="text-orange-500 focus:ring-orange-500" />
              <div><span class="text-xs font-bold text-slate-700">Single Select</span><p class="text-[10px] text-slate-400">Pick exactly one</p></div>
            </label>
            <label class="flex items-center gap-2 cursor-pointer p-3 rounded-xl border ${(group?.type || 'single') === 'multiple' ? 'border-orange-500 bg-orange-50' : 'border-slate-200'} flex-1">
              <input type="radio" name="modgroup-type" value="multiple" ${(group?.type || 'single') === 'multiple' ? 'checked' : ''} class="text-orange-500 focus:ring-orange-500" />
              <div><span class="text-xs font-bold text-slate-700">Multi Select</span><p class="text-[10px] text-slate-400">Pick multiple</p></div>
            </label>
          </div>
        </div>

        <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <label class="flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer">
            <input type="checkbox" id="modgroup-required" ${isReq ? 'checked' : ''} class="w-4 h-4 rounded text-orange-500 focus:ring-orange-500" />
            <span>Required Selection (Must choose option before adding to cart)</span>
          </label>
          <div class="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/60">
            <div>
              <label class="block text-[11px] font-bold text-slate-600 mb-1">Min Selections</label>
              <input id="modgroup-min" type="number" min="0" max="20" value="${minSel}" class="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none bg-white" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 mb-1">Max Selections</label>
              <input id="modgroup-max" type="number" min="1" max="20" value="${maxSel}" class="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:border-orange-500 focus:outline-none bg-white" />
            </div>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="text-xs font-bold text-slate-700 uppercase">Group Options</label>
            <button type="button" id="add-opt-btn" class="text-xs font-bold text-orange-600 hover:text-orange-700 cursor-pointer">+ Add Option</button>
          </div>
          <div id="options-list" class="space-y-2 max-h-48 overflow-y-auto">${optionRows || '<p class="text-xs text-slate-400 italic">No options yet. Click "+ Add Option" to start.</p>'}</div>
        </div>
      </form>
    `;
    return content;
  }

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-modgroup-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'save-modgroup-modal', label: isEdit ? 'Save Changes' : 'Add Group', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({ id: 'modgroup-modal', title: isEdit ? 'Edit Modifier Group' : 'New Modifier Group', content: renderContent(), footer, size: 'md' });

  function attachListeners() {
    document.querySelectorAll('input[name="modgroup-type"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll('input[name="modgroup-type"]').forEach(r => r.closest('label').classList.toggle('border-orange-500', r.checked));
        document.querySelectorAll('input[name="modgroup-type"]').forEach(r => r.closest('label').classList.toggle('bg-orange-50', r.checked));
        const maxInput = document.getElementById('modgroup-max');
        if (maxInput) {
          if (radio.value === 'single' && radio.checked) maxInput.value = '1';
        }
      });
    });

    document.getElementById('modgroup-required')?.addEventListener('change', (e) => {
      const minInput = document.getElementById('modgroup-min');
      if (minInput && e.target.checked && Number(minInput.value) === 0) {
        minInput.value = '1';
      }
    });

    document.getElementById('add-opt-btn')?.addEventListener('click', () => {
      options.push({ id: `opt-${Date.now()}`, name: '', price: 0, defaultSelected: false });
      refreshOptions();
    });

    container.querySelectorAll('[data-remove-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-remove-opt'));
        options.splice(idx, 1);
        refreshOptions();
      });
    });
  }

  function refreshOptions() {
    const listEl = document.getElementById('options-list');
    if (!listEl) return;
    listEl.innerHTML = options.map((opt, idx) => `
      <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
        <input data-opt-idx="${idx}" class="opt-name flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold focus:border-orange-500 focus:outline-none" value="${opt.name}" placeholder="Option name" />
        <input data-opt-idx="${idx}" class="opt-price w-20 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-right focus:border-orange-500 focus:outline-none" type="number" step="0.01" min="0" value="${opt.price}" placeholder="0" />
        <span class="text-[10px] font-bold text-slate-400">${sym}</span>
        <label class="flex items-center gap-1 text-[11px] font-bold text-slate-500 cursor-pointer pl-1 shrink-0">
          <input type="checkbox" data-opt-default="${idx}" ${opt.defaultSelected ? 'checked' : ''} class="rounded text-orange-500 focus:ring-orange-500" />
          <span>Default</span>
        </label>
        <button type="button" data-remove-opt="${idx}" class="h-8 w-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-sm font-bold transition cursor-pointer">✕</button>
      </div>
    `).join('') || '<p class="text-xs text-slate-400 italic">No options yet.</p>';
    attachListeners();
  }

  setTimeout(() => {
    document.getElementById('cancel-modgroup-modal')?.addEventListener('click', closeBoliModal);
    attachListeners();
    document.getElementById('save-modgroup-modal')?.addEventListener('click', () => {
      const name = document.getElementById('modgroup-name').value.trim();
      const type = document.querySelector('input[name="modgroup-type"]:checked')?.value || 'single';
      const required = document.getElementById('modgroup-required')?.checked === true;
      const minSelections = parseInt(document.getElementById('modgroup-min')?.value, 10) || (required ? 1 : 0);
      const maxSelections = parseInt(document.getElementById('modgroup-max')?.value, 10) || (type === 'single' ? 1 : 3);

      if (!name) { toast.error('Group name is required'); return; }

      const nameInputs = document.querySelectorAll('#options-list .opt-name');
      const priceInputs = document.querySelectorAll('#options-list .opt-price');
      const defaultInputs = document.querySelectorAll('#options-list [data-opt-default]');
      const finalOptions = [];
      nameInputs.forEach((input, idx) => {
        const optName = input.value.trim();
        const optPrice = parseFloat(priceInputs[idx]?.value) || 0;
        const defaultSelected = defaultInputs[idx]?.checked === true;
        if (optName) {
          finalOptions.push({
            id: options[idx]?.id || `opt-${Date.now()}-${idx}`,
            name: optName,
            price: optPrice,
            defaultSelected
          });
        }
      });

      const payload = {
        name,
        type,
        required,
        minSelections,
        maxSelections,
        options: finalOptions
      };

      if (isEdit) {
        store.updateModifierGroup(group.id, payload);
        toast.success('Modifier group updated');
      } else {
        store.addModifierGroup(payload);
        toast.success('Modifier group added');
      }
      closeBoliModal();
      renderSettingsComponent(container);
    });
  }, 0);
}

function openDenominationModal(denom = null, container) {
  const symbol = store.settings.currencySymbol || '$';
  const isEdit = !!denom;
  const value = denom ? denom.value : '';
  const label = denom ? (denom.label || '') : '';
  const type = denom?.type || '';

  const content = `
    <div class="space-y-4">
      ${BoliInput({ id: 'denom-label-input', label: 'Display Label', placeholder: `e.g. 100 Note / 50¢ Coin`, value: label })}
      ${BoliInput({ id: 'denom-value-input', label: `Denomination Value (${symbol})`, type: 'number', step: '0.01', min: '0', value: String(value || '') })}
      ${BoliSelect({
        id: 'denom-type-input',
        label: 'Type',
        selectedValue: type,
        options: [
          { value: '', label: 'Auto (Note / Coin)' },
          { value: 'Note', label: 'Note / Bill' },
          { value: 'Coin', label: 'Coin' },
        ]
      })}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-denom-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'save-denom-modal', label: isEdit ? 'Save Changes' : 'Add Denomination', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'denom-modal',
    title: isEdit ? 'Edit Denomination' : 'Add Denomination',
    content,
    footer,
    size: 'sm'
  });

  setTimeout(() => {
    document.getElementById('cancel-denom-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('save-denom-modal')?.addEventListener('click', () => {
      const value = parseFloat(document.getElementById('denom-value-input')?.value);
      if (!value || value <= 0) { toast.error('Enter a denomination value greater than 0'); return; }
      const enteredLabel = document.getElementById('denom-label-input')?.value.trim() || '';
      const label = enteredLabel || formatDenomLabel(value);
      const type = document.getElementById('denom-type-input')?.value || (value >= 1 ? 'Note' : 'Coin');
      const list = [...getDenominations(store.settings)];
      if (isEdit) {
        const idx = list.findIndex(d => d.id === denom.id);
        if (idx > -1) list[idx] = { ...list[idx], label, value, type };
      } else {
        list.push({ id: `denom-${Date.now()}`, label, value, type, enabled: true });
      }
      store.updateSettings({ denominations: list });
      toast.success(isEdit ? 'Denomination updated' : 'Denomination added');
      closeBoliModal();
    });
  }, 0);
}

function openAddPromoCodeModal(container) {
  const symbol = store.settings.currencySymbol || '$';
  const content = `
    <form id="add-promo-code-form" class="space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Coupon Code</label>
        <input id="new-promo-code" type="text" placeholder="e.g. SUMMER15" required class="w-full h-11 px-3.5 rounded-xl border border-slate-200 uppercase font-black tracking-wider text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Discount Type</label>
          <select id="new-promo-type" class="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/30">
            <option value="percent">Percentage (%)</option>
            <option value="fixed">Fixed Amount (${symbol})</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Discount Value</label>
          <input id="new-promo-val" type="number" step="0.5" min="0.1" placeholder="10" required class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Minimum Order Subtotal (${symbol})</label>
        <input id="new-promo-min" type="number" step="1" min="0" value="0" placeholder="0" class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30" />
        <span class="text-[11px] text-slate-400 mt-1 block">Leave at 0 if no minimum order amount is required.</span>
      </div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'promo-modal-cancel', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'promo-modal-save', label: 'Create Coupon', variant: 'primary', icon: '🏷️' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'add-promo-modal',
    title: 'Create Promotional Code',
    content,
    footer,
    size: 'sm'
  });

  setTimeout(() => {
    document.getElementById('promo-modal-cancel')?.addEventListener('click', closeBoliModal);
    document.getElementById('promo-modal-save')?.addEventListener('click', () => {
      const code = document.getElementById('new-promo-code')?.value.trim().toUpperCase();
      const discountType = document.getElementById('new-promo-type')?.value;
      const discountValue = parseFloat(document.getElementById('new-promo-val')?.value) || 0;
      const minOrder = parseFloat(document.getElementById('new-promo-min')?.value) || 0;

      if (!code) { toast.error('Please enter a coupon code'); return; }
      if (discountValue <= 0) { toast.error('Please enter a discount value greater than 0'); return; }

      const existing = (store.settings.promoCodes || []).find(p => p.code === code);
      if (existing) { toast.error(`Coupon code "${code}" already exists`); return; }

      const newPromo = {
        id: 'promo-' + Date.now(),
        code,
        discountType,
        discountValue,
        minOrder
      };

      const updated = [...(store.settings.promoCodes || []), newPromo];
      store.updateSettings({ promoCodes: updated });
      toast.success(`Coupon code ${code} created`);
      closeBoliModal();
      renderSettingsComponent(container);
    });
  }, 50);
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

function openRestoreBackupModal(container) {
  let parsedSnapshot = null;

  const buildPreviewHtml = (snapshot) => {
    if (!snapshot) return '';
    const manifest = snapshot.manifest;
    const isLegacy = !manifest;

    return `
      <div class="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider text-slate-700">Snapshot Inspection</span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-black ${isLegacy ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-emerald-100 text-emerald-800 border border-emerald-300'}">
            ${isLegacy ? 'Legacy Backup Format' : 'Enterprise Snapshot v1.0'}
          </span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-xs text-slate-600">
          <div><span class="font-bold text-slate-400">Created:</span> ${manifest?.createdAt ? new Date(manifest.createdAt).toLocaleString() : (snapshot.exportDate || 'Unknown')}</div>
          <div><span class="font-bold text-slate-400">Shop:</span> ${manifest?.shopName || snapshot.settings?.shopName || 'BoliPOS Lite'}</div>
        </div>
        <div class="pt-2 border-t border-slate-200">
          <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Collections Contained</div>
          <div class="flex flex-wrap gap-1.5">
            ${snapshot.products ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">🛍️ ${snapshot.products.length} Products</span>` : ''}
            ${snapshot.categories ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">📂 ${snapshot.categories.length} Categories</span>` : ''}
            ${snapshot.orders ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">🧾 ${snapshot.orders.length} Orders</span>` : ''}
            ${snapshot.customers ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">👥 ${snapshot.customers.length} Customers</span>` : ''}
            ${snapshot.reservations ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">📅 ${snapshot.reservations.length} Reservations</span>` : ''}
            ${snapshot.expenses ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">💸 ${snapshot.expenses.length} Expenses</span>` : ''}
            ${snapshot.outlets ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">🏬 ${snapshot.outlets.length} Outlets</span>` : ''}
            ${snapshot.modifierGroups ? `<span class="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">⚙️ ${snapshot.modifierGroups.length} Modifiers</span>` : ''}
          </div>
        </div>
      </div>

      <div class="mt-4 space-y-2">
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider">Restoration Strategy</label>
        <div class="grid grid-cols-2 gap-3">
          <label class="flex items-start gap-2.5 p-3 rounded-2xl border-2 cursor-pointer transition has-[:checked]:border-orange-500 has-[:checked]:bg-orange-50/40 border-slate-200 bg-white">
            <input type="radio" name="restore-mode" value="REPLACE" checked class="mt-0.5 text-orange-600 focus:ring-orange-500" />
            <div>
              <div class="text-xs font-extrabold text-slate-900">Replace All (Clean Restore)</div>
              <div class="text-[11px] text-slate-400 mt-0.5">Recommended for disaster recovery. Clears current database and writes snapshot.</div>
            </div>
          </label>
          <label class="flex items-start gap-2.5 p-3 rounded-2xl border-2 cursor-pointer transition has-[:checked]:border-orange-500 has-[:checked]:bg-orange-50/40 border-slate-200 bg-white">
            <input type="radio" name="restore-mode" value="MERGE" class="mt-0.5 text-orange-600 focus:ring-orange-500" />
            <div>
              <div class="text-xs font-extrabold text-slate-900">Merge &amp; Append</div>
              <div class="text-[11px] text-slate-400 mt-0.5">Deduplicates by record ID, updating matching items and keeping existing ones.</div>
            </div>
          </label>
        </div>
      </div>

      <div class="mt-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        ⚠️ <b>Caution:</b> Restoring will immediately update IndexedDB local cache and in-memory state. Please verify your file before confirming.
      </div>
    `;
  };

  const content = `
    <div class="space-y-4 text-left">
      <div class="border-2 border-dashed border-slate-300 hover:border-orange-500 transition rounded-2xl p-6 text-center cursor-pointer bg-slate-50/50" id="restore-dropzone">
        <input type="file" id="restore-file-input" accept=".json,application/json" class="hidden" />
        <div class="text-3xl mb-2">📁</div>
        <div class="text-xs font-extrabold text-slate-800">Choose Snapshot File or Drag &amp; Drop</div>
        <div class="text-[11px] text-slate-400 mt-0.5">Supports POSlite Enterprise Snapshots and legacy JSON exports</div>
      </div>

      <div id="restore-error-box" class="hidden p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-600 flex items-center gap-2">
        <span>⚠️</span> <span id="restore-error-text"></span>
      </div>

      <div id="restore-preview-container"></div>
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-restore-btn', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'confirm-restore-btn', label: 'Confirm &amp; Restore', variant: 'primary', disabled: true, className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'restore-backup-modal',
    title: '📥 Disaster Recovery &amp; 1-Click Restore',
    content,
    footer,
    size: 'lg'
  });

  setTimeout(() => {
    const fileInput = document.getElementById('restore-file-input');
    const dropzone = document.getElementById('restore-dropzone');
    const confirmBtn = document.getElementById('confirm-restore-btn');
    const errorBox = document.getElementById('restore-error-box');
    const errorText = document.getElementById('restore-error-text');
    const previewContainer = document.getElementById('restore-preview-container');

    document.getElementById('cancel-restore-btn')?.addEventListener('click', closeBoliModal);

    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('border-orange-500', 'bg-orange-50/30'); });
    dropzone?.addEventListener('dragleave', () => { dropzone.classList.remove('border-orange-500', 'bg-orange-50/30'); });
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('border-orange-500', 'bg-orange-50/30');
      if (e.dataTransfer.files?.[0]) processFile(e.dataTransfer.files[0]);
    });

    fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.[0]) processFile(e.target.files[0]);
    });

    const processFile = (file) => {
      if (!file.name.endsWith('.json')) {
        showError('File must be a valid JSON (.json) snapshot');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const json = JSON.parse(ev.target.result);
          if (!json || typeof json !== 'object') {
            throw new Error('File contents is not a valid JSON object');
          }
          if (!json.products && !json.categories && !json.orders && !json.settings && !json.customers) {
            throw new Error('File does not contain valid POSlite collections (products, orders, customers, etc.)');
          }
          parsedSnapshot = json;
          hideError();
          previewContainer.innerHTML = buildPreviewHtml(parsedSnapshot);
          if (confirmBtn) confirmBtn.disabled = false;
        } catch (err) {
          showError(`Invalid Snapshot: ${err.message}`);
        }
      };
      reader.readAsText(file);
    };

    const showError = (msg) => {
      parsedSnapshot = null;
      if (errorText) errorText.textContent = msg;
      errorBox?.classList.remove('hidden');
      if (previewContainer) previewContainer.innerHTML = '';
      if (confirmBtn) confirmBtn.disabled = true;
    };

    const hideError = () => {
      errorBox?.classList.add('hidden');
    };

    confirmBtn?.addEventListener('click', async () => {
      if (!parsedSnapshot) return;
      const mode = document.querySelector('input[name="restore-mode"]:checked')?.value || 'REPLACE';
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Restoring Snapshot...';
      try {
        const res = await store.restoreFromSnapshot(parsedSnapshot, { mode });
        toast.success(`Restored successfully (${res.counts.products} products, ${res.counts.orders} orders)`);
        closeBoliModal();
        renderSettingsComponent(container);
      } catch (err) {
        toast.error(`Restore failed: ${err.message}`);
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Confirm & Restore';
      }
    });
  }, 50);
}

