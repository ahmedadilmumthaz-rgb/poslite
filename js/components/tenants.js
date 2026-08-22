// BoliFlow POS — Tenant Management (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { BoliStatGroup } from '../../src/ui/stat-card.js';
import { BoliInput, BoliSelect } from '../../src/ui/input.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { toast } from '../toast.js';
import { api } from '../api-client.js';

const PLAN_MRR = { FREE: 0, LITE: 29, PRO: 99, ENTERPRISE: 299 };
const PLAN_LABELS = { FREE: 'Free', LITE: 'Lite', PRO: 'Pro', ENTERPRISE: 'Enterprise' };

function mapApiTenant(t) {
  const plan = (t.plan || 'FREE').toUpperCase();
  return {
    id: t.id,
    name: t.name,
    domain: t.slug ? `${t.slug}.boliflow.com` : `${(t.name || '').toLowerCase().replace(/\s+/g, '')}.app`,
    contactEmail: '-',
    plan: PLAN_LABELS[plan] || t.plan,
    mrr: PLAN_MRR[plan] ?? 0,
    outletsCount: t.outletsCount || 1,
    status: t.status || 'ACTIVE',
    createdAt: (t.createdAt || '').slice(0, 10),
  };
}

let lastTenantSync = 0;
async function syncTenantsFromApi() {
  const now = Date.now();
  if (now - lastTenantSync < 30000) return;
  lastTenantSync = now;

  if (!api.getToken() || !api.isOnline()) return;

  try {
    const data = await api.getTenants();
    if (data && data.length) {
      store.setTenants(data.map(mapApiTenant));
    }
  } catch (err) {
    console.warn('[Tenants] API sync failed, keeping local data:', err.message);
  }
}

export function renderTenantsComponent(container) {
  const tenants = store.tenants || [];
  const symbol = store.settings.currencySymbol || '$';

  const totalMrr = tenants.reduce((sum, t) => sum + (t.mrr || 0), 0);
  const activeCount = tenants.filter(t => t.status === 'ACTIVE').length;
  const trialCount = tenants.filter(t => t.status === 'TRIALING').length;
  const suspendedCount = tenants.filter(t => t.status === 'SUSPENDED').length;
  const totalOutlets = tenants.reduce((sum, t) => sum + (t.outletsCount || 1), 0);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ACTIVE': return BoliBadge({ label: '● Active', variant: 'success' });
      case 'TRIALING': return BoliBadge({ label: '⚡ Trialing', variant: 'warning' });
      default: return BoliBadge({ label: '✖ Suspended', variant: 'danger' });
    }
  };

  const columns = [
    { key: 'tenant', label: 'Tenant & Domain' },
    { key: 'plan', label: 'Subscription Plan' },
    { key: 'mrr', label: 'Billing MRR' },
    { key: 'outlets', label: 'Outlets' },
    { key: 'status', label: 'Status' },
    { key: 'created', label: 'Created Date' },
    { key: 'actions', label: 'Actions', align: 'right' }
  ];

  const renderRow = (tenant) => {
    return BoliTableRow({
      cells: [
        { html: `
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-gradient-to-tr from-slate-900 to-slate-700 text-white font-extrabold text-sm flex items-center justify-center shadow-sm shrink-0">
              ${tenant.name.charAt(0)}
            </div>
            <div>
              <div class="font-extrabold text-slate-900 text-sm">${tenant.name}</div>
              <div class="text-xs text-slate-400 font-mono">${tenant.domain} • ${tenant.contactEmail || '-'}</div>
            </div>
          </div>
        `},
        { html: BoliBadge({ label: tenant.plan, variant: 'neutral' })},
        { html: `<span class="font-black text-slate-900 text-sm">${formatCurrency(tenant.mrr, symbol)} <span class="text-[10px] text-slate-400 font-normal">/mo</span></span>` },
        { html: `<span class="font-bold text-slate-700 text-sm">${tenant.outletsCount || 1} location(s)</span>` },
        { html: getStatusBadge(tenant.status) },
        { html: `<span class="text-xs text-slate-400">${tenant.createdAt}</span>` },
        { align: 'right', html: `
          <div class="flex items-center justify-end gap-2">
            <button data-invite-user-tenant-id="${tenant.id}" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-600 font-extrabold text-xs transition border border-blue-200">
              Invite User ✉️
            </button>
            <button data-switch-tenant-id="${tenant.id}" class="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-extrabold text-xs transition border border-orange-200">
              Switch Context 🔄
            </button>
            <button data-toggle-tenant-status-id="${tenant.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition">
              ${tenant.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
            </button>
          </div>
        `}
      ]
    });
  };

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <!-- HEADER -->
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">SaaS Tenant Management</h1>
            ${BoliBadge({ label: 'SUPER ADMIN', variant: 'primary' })}
          </div>
          <p class="text-slate-400 text-sm mt-0.5">Platform multi-tenant directory, subscription tiers, and billing MRR</p>
        </div>
        <div class="flex items-center gap-3">
          ${BoliButton({ id: 'access-requests-btn', label: 'Access Requests', variant: 'secondary', icon: '📨' })}
          ${BoliButton({ id: 'add-tenant-btn', label: 'Onboard New Tenant', variant: 'primary', icon: '+' })}
        </div>
      </div>

      <!-- METRIC CARDS BANNER -->
      ${BoliStatGroup({
        stats: [
          { label: 'Total Platform MRR', value: formatCurrency(totalMrr, symbol), subtext: '↑ Monthly Recurring', icon: '💰', trendColor: 'text-emerald-600' },
          { label: 'Active Tenants', value: `${activeCount} / ${tenants.length}`, subtext: `● ${activeCount} Paying`, icon: '🏢', trendColor: 'text-emerald-600' },
          { label: 'Trial & Suspended', value: trialCount + suspendedCount, subtext: `${trialCount} Trialing • ${suspendedCount} Suspended`, icon: '⏸️' },
          { label: 'Connected Outlets', value: totalOutlets, subtext: 'Across all tenants', icon: '🏬' }
        ],
        className: 'mb-8'
      })}

      <!-- TENANTS DIRECTORY TABLE CARD -->
      ${BoliCard({
        className: 'overflow-hidden',
        content: `
          <div class="flex items-center justify-between p-6 pb-4 border-b border-slate-100">
            <h3 class="text-lg font-bold text-slate-900">Tenant Accounts Directory</h3>
            <span class="text-xs text-slate-400 font-semibold">Showing ${tenants.length} provisioned tenant(s)</span>
          </div>
          ${BoliTable({
            id: 'tenants-table',
            columns,
            rows: tenants,
            renderRow,
            emptyMessage: 'No tenants provisioned yet.'
          })}
        `
      })}
    </div>
  `;

  // Attach Handlers
  container.querySelectorAll('[data-switch-tenant-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tenantId = btn.getAttribute('data-switch-tenant-id');
      const tenant = tenants.find(t => t.id === tenantId);
      if (tenant && confirm(`Impersonate & switch active store context to "${tenant.name}"?`)) {
        store.switchTenantContext(tenantId);
        bus.emit(EVENTS.TENANT_CHANGED, { tenantId });
        alert(`Successfully switched active tenant context to ${tenant.name}!`);
        location.reload();
      }
    });
  });

    container.querySelectorAll('[data-toggle-tenant-status-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tenantId = btn.getAttribute('data-toggle-tenant-status-id');
        const tenant = tenants.find(t => t.id === tenantId);
        if (!tenant) return;
        const newStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
        store.toggleTenantStatus(tenantId);
        renderTenantsComponent(container);
        try {
          await api.updateTenant(tenantId, { status: newStatus });
        } catch (err) {
          toast.error(`API failed: ${err.message}`);
        }
      });
    });

    container.querySelectorAll('[data-invite-user-tenant-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenantId = btn.getAttribute('data-invite-user-tenant-id');
        const tenant = tenants.find(t => t.id === tenantId);
        if (tenant) openInviteUserModal(tenant);
      });
    });

    document.getElementById('add-tenant-btn')?.addEventListener('click', () => {
    openNewTenantModal();
  });

  document.getElementById('access-requests-btn')?.addEventListener('click', () => {
    openAccessRequestsModal();
  });

  // Refresh tenant directory from API (with local fallback)
  syncTenantsFromApi();
}

async function openNewTenantModal() {
  const planOptions = [
    { value: 'Pro Cafe Plan', label: 'Pro Cafe Plan ($99/mo)' },
    { value: 'Enterprise SaaS', label: 'Enterprise SaaS ($299/mo)' },
    { value: 'Lite Plan', label: 'Lite Plan ($29/mo)' },
    { value: 'Free Trial', label: 'Free Trial ($0/mo)' }
  ];

  const content = `
    <form id="tenant-form" class="space-y-4">
      ${BoliInput({ id: 'tenant-name-input', label: 'Company Name', placeholder: 'e.g. Espresso House', required: true })}
      ${BoliInput({ id: 'tenant-email-input', label: 'Admin Email', type: 'email', placeholder: 'admin@example.com', required: true })}
      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'tenant-password-input', label: 'Admin Password', type: 'password', placeholder: 'Min 8 chars, 1 upper, 1 lower, 1 number', required: true })}
        ${BoliSelect({ id: 'tenant-plan-select', label: 'Plan Tier', options: planOptions })}
      </div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-tenant-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-tenant-modal', label: 'Provision Tenant', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'tenant-modal',
    title: 'Onboard New SaaS Tenant',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-tenant-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-tenant-modal')?.addEventListener('click', async () => {
      const name = document.getElementById('tenant-name-input').value.trim();
      const email = document.getElementById('tenant-email-input').value.trim();
      const password = document.getElementById('tenant-password-input').value;
      const plan = document.getElementById('tenant-plan-select').value;

      if (!name || !email || !password) {
        toast.warning('Please fill in all required fields');
        return;
      }

      const btn = document.getElementById('submit-tenant-modal');
      btn.textContent = 'Creating...';
      btn.disabled = true;

      try {
        const result = await api.request('/onboarding/create-tenant', {
          method: 'POST',
          body: JSON.stringify({
            businessName: name,
            owner: { name, email, password },
            outlet: { name: `${name} - Main` },
          }),
        });

        toast.success(`Tenant "${name}" created successfully!`);
        store.addTenant({
          id: result.tenantId || `tenant-${Date.now()}`,
          name,
          domain: `${name.toLowerCase().replace(/\s+/g, '')}.app`,
          contactEmail: email,
          plan,
          status: 'ACTIVE',
        });
        closeBoliModal();
        const mainContent = document.getElementById('main-content');
        if (mainContent) renderTenantsComponent(mainContent);
      } catch (err) {
        toast.error(err.message || 'Failed to create tenant');
        btn.textContent = 'Provision Tenant';
        btn.disabled = false;
      }
    });
  }, 0);
}

function openInviteUserModal(tenant) {
  const roleOptions = [
    { value: 'MANAGER', label: 'Store Manager' },
    { value: 'CASHIER', label: 'Cashier' },
    { value: 'KITCHEN', label: 'Kitchen Staff' },
  ];

  const content = `
    <form id="invite-form" class="space-y-4">
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-2">
        <p class="text-xs text-slate-500 font-semibold">Inviting to:</p>
        <p class="text-sm font-bold text-slate-900">${tenant.name}</p>
      </div>
      ${BoliInput({ id: 'invite-email-input', label: 'Email Address', type: 'email', placeholder: 'teammate@example.com', required: true })}
      ${BoliInput({ id: 'invite-name-input', label: 'Name (optional)', placeholder: 'John Doe' })}
      ${BoliSelect({ id: 'invite-role-select', label: 'Role', options: roleOptions })}
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-invite-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-invite-modal', label: 'Send Invite', variant: 'primary', icon: '✉️', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'invite-modal',
    title: 'Invite Team Member',
    content,
    footer,
    size: 'sm',
  });

  setTimeout(() => {
    document.getElementById('cancel-invite-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-invite-modal')?.addEventListener('click', async () => {
      const email = document.getElementById('invite-email-input').value.trim();
      const name = document.getElementById('invite-name-input').value.trim();
      const role = document.getElementById('invite-role-select').value;

      if (!email) {
        toast.warning('Please enter an email address');
        return;
      }

      const btn = document.getElementById('submit-invite-modal');
      btn.textContent = 'Sending...';
      btn.disabled = true;

      try {
        const data = await api.invite(email, role, name, tenant.id);
        toast.success(`Invite sent to ${email}!`);
        closeBoliModal();
        const mainContent = document.getElementById('main-content');
        if (mainContent) renderTenantsComponent(mainContent);
      } catch (err) {
        toast.error(err.message || 'Failed to send invite');
        btn.textContent = 'Send Invite';
        btn.disabled = false;
      }
    });
  }, 0);
}
