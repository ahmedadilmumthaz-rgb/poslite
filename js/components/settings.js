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
import { toast } from '../toast.js';
import { api } from '../api-client.js';

function formatCurrency(val, sym = '$') { return `${sym}${Number(val || 0).toFixed(2)}`; }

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
      <div class="flex-1 min-w-0">
        <div class="font-extrabold text-slate-900 text-sm flex items-center gap-2">
          <span class="truncate">${o.name}</span>
          ${o.id === activeOutletId ? BoliBadge({ label: 'ACTIVE', variant: 'primary' }) : ''}
        </div>
        <div class="text-xs text-slate-400 mt-0.5 truncate">${o.address || 'No address'} • Code: ${o.code}</div>
      </div>
      <div class="flex items-center gap-2 ml-3 shrink-0">
        <button data-edit-outlet="${o.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition">Edit</button>
        ${o.id !== activeOutletId
          ? `<button data-delete-outlet="${o.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition">Remove</button>`
          : ''
        }
        ${o.id !== activeOutletId
          ? `<button data-switch-outlet="${o.id}" class="h-8 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition">Switch</button>`
          : '<span class="text-xs font-bold text-emerald-600">✓ Active</span>'
        }
      </div>
    </div>
  `).join('');

  // ── Modifier Group Cards ──
  const modGroupCards = modifierGroups.map(g => `
    <div class="p-4 rounded-2xl border border-slate-200 bg-white">
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2">
          <span class="font-extrabold text-slate-900 text-sm">${g.name}</span>
          ${BoliBadge({ label: g.type === 'single' ? 'Single Select' : 'Multi Select', variant: g.type === 'single' ? 'primary' : 'secondary' })}
        </div>
        <div class="flex items-center gap-2">
          <button data-edit-modgroup="${g.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition">Edit</button>
          <button data-delete-modgroup="${g.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition">Remove</button>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5 mt-2">
        ${(g.options || []).map(opt => `
          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${opt.price > 0 ? 'bg-orange-50 text-orange-700' : 'bg-slate-100 text-slate-600'}">
            ${opt.name}
            ${opt.price > 0 ? `<span class="text-orange-500">+${formatCurrency(opt.price, settings.currencySymbol || '$')}</span>` : ''}
          </span>
        `).join('')}
        ${(!g.options || g.options.length === 0) ? '<span class="text-xs text-slate-400 italic">No options</span>' : ''}
      </div>
    </div>
  `).join('');

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Settings</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage store outlets, modifier groups, business details, and backup</p>
        </div>
      </div>

      <div class="max-w-3xl space-y-6">
        <!-- SUBSCRIPTION BANNER -->
        ${BoliCard({
          className: 'bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-6 text-white shadow-xl',
          content: `
            <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  ${BoliBadge({ label: 'Active Plan', variant: 'primary' })}
                  <h2 class="text-xl font-black">${settings.subscriptionTier || 'Free BoliFlow SaaS'}</h2>
                </div>
                <p class="text-xs text-slate-300 mt-1">Multi-location POS, Kitchen Display, cloud sync & automated reports.</p>
              </div>
              <div class="flex items-center gap-2">
                ${BoliButton({ id: 'export-json-btn', label: 'Export Backup', variant: 'secondary', icon: '💾' })}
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
                <p class="text-xs text-slate-400">Add, edit, or remove locations. Switch the active register.</p>
              </div>
              ${BoliButton({ id: 'add-outlet-btn', label: 'Add Outlet', variant: 'primary', size: 'sm' })}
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

        <!-- BUSINESS PROFILE & TAX -->
        ${BoliCard({
          className: 'p-6 space-y-6',
          content: `
            <h3 class="text-lg font-bold text-slate-900 pb-4 border-b border-slate-100">⚙️ Business Details & Tax</h3>
            <form id="settings-form" class="space-y-4">
              ${BoliInput({ id: 'set-shop-name', label: 'Business / Shop Name', value: settings.shopName })}
              <div class="grid grid-cols-2 gap-4">
                ${BoliInput({ id: 'set-tax-rate', label: 'Tax / GST Rate (%)', type: 'number', value: settings.taxRate })}
                ${BoliSelect({ id: 'set-currency', label: 'Currency', options: currencyOptions, selectedValue: settings.currencySymbol })}
              </div>
              ${BoliInput({ id: 'set-address', label: 'Address', value: settings.shopAddress })}
              ${BoliInput({ id: 'set-phone', label: 'Phone', value: settings.shopPhone })}
              ${BoliInput({ id: 'set-receipt-header', label: 'Receipt Header', value: settings.receiptHeader })}
              ${BoliInput({ id: 'set-footer', label: 'Receipt Footer Note', value: settings.receiptFooter })}
              <div class="pt-4 border-t border-slate-100 flex items-center justify-between">
                ${BoliButton({ id: 'reset-sample-data-btn', label: 'Reset Demo Data', variant: 'danger', size: 'sm' })}
                ${BoliButton({ id: 'save-settings-btn', label: 'Save Settings', variant: 'primary', className: 'h-12 px-8' })}
              </div>
            </form>
          `
        })}
      </div>
    </div>
  `;

  // ── Event Handlers ──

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
  document.getElementById('add-outlet-btn')?.addEventListener('click', () => openOutletModal(null, container));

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

  // Settings form save
  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const settingsData = {
      shopName: document.getElementById('set-shop-name').value,
      taxRate: parseFloat(document.getElementById('set-tax-rate').value) || 0,
      currencySymbol: document.getElementById('set-currency').value,
      shopAddress: document.getElementById('set-address').value,
      shopPhone: document.getElementById('set-phone').value,
      receiptHeader: document.getElementById('set-receipt-header').value,
      receiptFooter: document.getElementById('set-footer').value,
    };
    store.updateSettings(settingsData);
    bus.emit(EVENTS.SETTINGS_CHANGED);
    if (api.getToken() && api.isOnline()) {
      try { await api.updateStoreSettings(settingsData); toast.success('Settings saved & synced'); } catch { toast.warning('Saved locally, server sync failed'); }
    } else {
      toast.success('Settings saved');
    }
  });

  // Export
  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const backup = { products: store.products, categories: store.categories, orders: store.orders, settings: store.settings, outlets: store.outlets, modifierGroups: store.modifierGroups, exportDate: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `BoliFlow_Backup_${new Date().toISOString().slice(0, 10)}.json`; a.click();
  });

  // Reset
  document.getElementById('reset-sample-data-btn')?.addEventListener('click', () => {
    if (confirm('Reset all data to original demo catalog? This cannot be undone.')) {
      store.resetToSampleData(); location.reload();
    }
  });

  // Team: Invite Team Member
  document.getElementById('invite-team-btn')?.addEventListener('click', () => openInviteUserModal(container));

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
                ${u.active === false ? '<span class="text-[10px] text-red-500 font-bold">(Inactive)</span>' : ''}
              </div>
              <div class="text-[11px] text-slate-400 mt-0.5">${u.email}</div>
            </div>
          </div>
          ${u.active !== false && u.role !== 'OWNER' && u.role !== 'SUPER_ADMIN' ? `
            <button data-deactivate-user="${u.id}" class="h-8 px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer">
              Deactivate
            </button>
          ` : ''}
        </div>
      `).join('');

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
      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'outlet-code', label: 'Outlet Code', value: outlet?.code || '', placeholder: 'e.g. BF-01', required: true })}
        ${BoliSelect({ id: 'outlet-status', label: 'Status', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }], selectedValue: outlet?.status || 'ACTIVE' })}
      </div>
      ${BoliInput({ id: 'outlet-address', label: 'Address', value: outlet?.address || '', placeholder: 'Full address...' })}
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
    document.getElementById('cancel-outlet-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('save-outlet-modal')?.addEventListener('click', () => {
      const name = document.getElementById('outlet-name').value.trim();
      const code = document.getElementById('outlet-code').value.trim();
      const status = document.getElementById('outlet-status').value;
      const address = document.getElementById('outlet-address').value.trim();
      if (!name || !code) { toast.error('Name and code are required'); return; }
      if (isEdit) {
        store.updateOutlet(outlet.id, { name, code, status, address });
        toast.success('Outlet updated');
      } else {
        store.addOutlet({ name, code, status, address });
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

  function renderContent() {
    const optionRows = options.map((opt, idx) => `
      <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
        <input data-opt-idx="${idx}" class="opt-name flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold focus:border-orange-500 focus:outline-none" value="${opt.name}" placeholder="Option name" />
        <input data-opt-idx="${idx}" class="opt-price w-20 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-right focus:border-orange-500 focus:outline-none" type="number" step="0.01" min="0" value="${opt.price}" placeholder="0" />
        <span class="text-[10px] font-bold text-slate-400">${sym}</span>
        <button type="button" data-remove-opt="${idx}" class="h-8 w-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-sm font-bold transition">✕</button>
      </div>
    `).join('');

    const content = `
      <form id="modgroup-form" class="space-y-4">
        ${BoliInput({ id: 'modgroup-name', label: 'Group Name', value: group?.name || '', placeholder: 'e.g. Milk Choice, Syrup Flavor', required: true })}
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1.5">Selection Type</label>
          <div class="flex gap-3">
            <label class="flex items-center gap-2 cursor-pointer p-3 rounded-xl border ${(group?.type || 'single') === 'single' ? 'border-orange-500 bg-orange-50' : 'border-slate-200'} flex-1">
              <input type="radio" name="modgroup-type" value="single" ${(group?.type || 'single') === 'single' ? 'checked' : ''} class="text-orange-500 focus:ring-orange-500" />
              <div><span class="text-xs font-bold text-slate-700">Single Select</span><p class="text-[10px] text-slate-400">Pick one option</p></div>
            </label>
            <label class="flex items-center gap-2 cursor-pointer p-3 rounded-xl border ${(group?.type || 'single') === 'multiple' ? 'border-orange-500 bg-orange-50' : 'border-slate-200'} flex-1">
              <input type="radio" name="modgroup-type" value="multiple" ${(group?.type || 'single') === 'multiple' ? 'checked' : ''} class="text-orange-500 focus:ring-orange-500" />
              <div><span class="text-xs font-bold text-slate-700">Multi Select</span><p class="text-[10px] text-slate-400">Pick multiple</p></div>
            </label>
          </div>
        </div>
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="text-xs font-bold text-slate-700 uppercase">Options</label>
            <button type="button" id="add-opt-btn" class="text-xs font-bold text-orange-600 hover:text-orange-700">+ Add Option</button>
          </div>
          <div id="options-list" class="space-y-2">${optionRows || '<p class="text-xs text-slate-400 italic">No options yet. Click "+ Add Option" to start.</p>'}</div>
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
    // Radio type change styling
    document.querySelectorAll('input[name="modgroup-type"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll('input[name="modgroup-type"]').forEach(r => r.closest('label').classList.toggle('border-orange-500', r.checked));
        document.querySelectorAll('input[name="modgroup-type"]').forEach(r => r.closest('label').classList.toggle('bg-orange-50', r.checked));
      });
    });

    // Add option
    document.getElementById('add-opt-btn')?.addEventListener('click', () => {
      options.push({ id: `opt-${Date.now()}`, name: '', price: 0 });
      refreshOptions();
    });

    // Remove option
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
        <button type="button" data-remove-opt="${idx}" class="h-8 w-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center text-sm font-bold transition">✕</button>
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
      if (!name) { toast.error('Group name is required'); return; }
      // Collect option values from inputs
      const nameInputs = document.querySelectorAll('#options-list .opt-name');
      const priceInputs = document.querySelectorAll('#options-list .opt-price');
      const finalOptions = [];
      nameInputs.forEach((input, idx) => {
        const optName = input.value.trim();
        const optPrice = parseFloat(priceInputs[idx]?.value) || 0;
        if (optName) {
          finalOptions.push({ id: options[idx]?.id || `opt-${Date.now()}-${idx}`, name: optName, price: optPrice });
        }
      });
      if (isEdit) {
        store.updateModifierGroup(group.id, { name, type, options: finalOptions });
        toast.success('Modifier group updated');
      } else {
        store.addModifierGroup({ name, type, options: finalOptions });
        toast.success('Modifier group added');
      }
      closeBoliModal();
      renderSettingsComponent(container);
    });
  }, 0);
}
