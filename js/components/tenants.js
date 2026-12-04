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
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { toast } from '../toast.js';
import { api } from '../api-client.js';

const PLAN_MRR = { FREE: 0, LITE: 29, PRO: 99, ENTERPRISE: 299 };
const PLAN_LABELS = { FREE: 'Free', LITE: 'Lite', PRO: 'Pro', ENTERPRISE: 'Enterprise' };

let pendingUpgrades = [];
let lastUpgradeSync = 0;

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function mapApiTenant(t) {
  const plan = (t.plan || 'FREE').toUpperCase();
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    domain: t.domains?.[0]?.domain || '—',
    contactEmail: t.contactEmail || '—',
    plan: PLAN_LABELS[plan] || t.plan,
    mrr: PLAN_MRR[plan] ?? 0,
    outletsCount: t.outletsCount || 0,
    status: t.status || 'ACTIVE',
    createdAt: (t.createdAt || '').slice(0, 10),
  };
}

let lastTenantSync = 0;
let tenantQuery = { page: 1, pageSize: 20, q: '', status: '', plan: '' };
let tenantPagination = { total: 0, totalPages: 0, page: 1, pageSize: 20 };
let tenantStats = null;
let tenantLoading = false;

async function syncTenantsFromApi(force = false) {
  const now = Date.now();
  if (!force && now - lastTenantSync < 30000) return false;
  lastTenantSync = now;

  if (!api.getToken() || !api.isOnline()) return false;

  try {
    const [data, stats] = await Promise.all([
      api.getTenants(tenantQuery),
      api.getTenantStats(),
    ]);
    const list = Array.isArray(data?.data) ? data.data : [];
    store.setTenants(list.map(mapApiTenant));
    tenantPagination = {
      total: data?.total ?? list.length,
      totalPages: data?.totalPages ?? 0,
      page: data?.page ?? tenantQuery.page,
      pageSize: data?.pageSize ?? tenantQuery.pageSize,
    };
    tenantStats = stats || null;
    return true;
  } catch (err) {
    console.warn('[Tenants] API sync failed, keeping local data:', err.message);
    return false;
  }
}

// ── Pending PRO upgrade requests (bank-transfer flow) ──
async function loadUpgradeRequests(container) {
  const now = Date.now();
  if (now - lastUpgradeSync < 20000) return;
  lastUpgradeSync = now;

  if (!api.getToken() || !api.isOnline()) return;

  try {
    const data = await api.getUpgradeRequests('PENDING');
    const list = Array.isArray(data) ? data : [];
    if (JSON.stringify(list) !== JSON.stringify(pendingUpgrades)) {
      pendingUpgrades = list;
      if (document.getElementById('main-content')) renderTenantsComponent(container);
    }
  } catch (err) {
    console.warn('[Tenants] Upgrade sync failed, keeping local data:', err.message);
  }
}

function upgradeInboxHtml() {
  if (!pendingUpgrades.length) return '';
  const rows = pendingUpgrades.map(u => {
    const receiptHtml = u.receiptUrl
      ? (u.receiptUrl.startsWith('data:') || /\.(png|jpe?g|webp|gif)(\?|$)/.test(u.receiptUrl))
        ? `<a href="${u.receiptUrl}" target="_blank" rel="noopener" class="text-emerald-600 font-bold text-xs underline">🖼 Receipt</a>`
        : `<a href="${u.receiptUrl}" target="_blank" rel="noopener" class="text-emerald-600 font-bold text-xs underline">📄 Receipt (PDF)</a>`
      : '<span class="text-xs text-slate-300 font-bold">—</span>';
    return `
      <div class="flex flex-col sm:flex-row sm:items-center gap-3 border border-slate-100 rounded-2xl p-4 bg-white">
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-slate-900 text-sm">${esc(u.tenant?.name || 'Unknown tenant')}</span>
            ${BoliBadge({ label: 'PRO', variant: 'warning' })}
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold">$${Number(u.priceMonthly).toFixed(2)}/mo</span>
          </div>
          <p class="text-[11px] text-slate-500 mt-1">${new Date(u.createdAt).toLocaleString()} · ${u.outletCount} outlet(s) · Ref <code class="bg-slate-100 px-1 py-0.5 rounded text-slate-700">${u.paymentReference}</code></p>
        </div>
        <div class="flex items-center gap-2">
          ${receiptHtml}
          <button data-upgrade-approve="${u.id}" class="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition">Approve</button>
          <button data-upgrade-reject="${u.id}" class="h-8 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold border border-red-100 transition">Reject</button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-100 rounded-3xl p-5 mb-8">
      <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h3 class="text-lg font-bold text-slate-900">Pending PRO Upgrades</h3>
          <p class="text-xs text-slate-500 mt-0.5">Bank-transfer upgrade requests awaiting review and activation</p>
        </div>
        ${BoliBadge({ label: `${pendingUpgrades.length} Pending`, variant: 'warning' })}
</div>
      </div>
    </div>
  `;
}

// ── Access Requests modal (SUPER_ADMIN reviews public sign-up requests) ──
async function openAccessRequestsModal() {
  let requests = [];
  let filter = 'PENDING';
  try {
    requests = await api.getAccessRequests();
  } catch (err) {
    toast.error(err.message || 'Failed to load access requests');
    return;
  }
  let list = Array.isArray(requests) ? requests : [];

  const statusBadge = (s) => {
    if (s === 'APPROVED') return BoliBadge({ label: '● Approved', variant: 'success' });
    if (s === 'REJECTED') return BoliBadge({ label: '✖ Rejected', variant: 'danger' });
    return BoliBadge({ label: '⏳ Pending', variant: 'warning' });
  };

  const renderRows = (items) => items.map(r => `
    <div class="flex flex-col sm:flex-row sm:items-center gap-3 border border-slate-100 rounded-2xl p-4 bg-white">
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-bold text-slate-900 text-sm">${esc(r.businessName)}</span>
          ${statusBadge(r.status)}
          ${r.flagged ? BoliBadge({ label: `⚠ Flagged — ${esc(r.flagReason || 'prior account')}`, variant: 'danger' }) : ''}
        </div>
        <p class="text-[11px] text-slate-500 mt-1">${esc(r.name)} • ${esc(r.email)}${r.phone ? ` • ${esc(r.phone)}` : ''} • ${new Date(r.createdAt).toLocaleString()}</p>
      </div>
      <div class="flex items-center gap-2">
        ${r.status === 'PENDING' ? `
          <button data-access-approve="${r.id}" class="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition">Approve</button>
          <button data-access-reject="${r.id}" class="h-8 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold border border-red-100 transition">Reject</button>
        ` : (r.tenantId ? `<span class="text-[10px] px-2 py-1 rounded-full bg-slate-100 text-slate-500 font-bold">Tenant provisioned</span>` : '')}
      </div>
    </div>
  `).join('');

  const renderBody = () => {
    const items = filter === 'ALL' ? list : list.filter(r => r.status === filter);
    return `<div id="access-requests-list" class="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
      ${items.length ? renderRows(items) : '<p class="text-center text-xs text-slate-400 py-8 font-bold">No requests in this status.</p>'}
    </div>`;
  };

  const content = `
    <div class="mb-4 flex items-center gap-2 flex-wrap">
      ${['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map(t => `
        <button data-access-tab="${t}" class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${filter === t ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${t}</button>
      `).join('')}
    </div>
    ${renderBody()}
  `;

  const footer = BoliButton({ id: 'access-requests-close-btn', label: 'Close', variant: 'secondary' });

  openBoliModalWithFooter({ id: 'access-requests-modal', title: 'Access Requests', content, footer, size: 'md' });

  setTimeout(() => {
    const paintTabs = () => {
      document.querySelectorAll('[data-access-tab]').forEach(b => {
        const on = b.getAttribute('data-access-tab') === filter;
        b.className = `px-3 py-1.5 rounded-lg text-xs font-bold transition ${on ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`;
      });
    };

    const rerenderList = () => {
      const listEl = document.getElementById('access-requests-list');
      if (!listEl) return;
      listEl.outerHTML = renderBody();
      wire();
    };

    const wire = () => {
      paintTabs();
      document.querySelectorAll('[data-access-tab]').forEach(btn => {
        btn.addEventListener('click', () => { filter = btn.getAttribute('data-access-tab'); rerenderList(); });
      });
      document.querySelectorAll('[data-access-approve]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-access-approve');
          const req = list.find(x => x.id === id);
          if (!confirm(`Approve access for "${req?.businessName}" (${req?.email})?\n\nThis creates the tenant and emails a sign-up invite to the owner.`)) return;
          btn.disabled = true;
          try {
            await api.approveAccessRequest(id);
            toast.success('Access approved — invite email sent');
            list = await api.getAccessRequests();
            rerenderList();
          } catch (err) {
            toast.error(err.message || 'Failed to approve request');
            btn.disabled = false;
          }
        });
      });
      document.querySelectorAll('[data-access-reject]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-access-reject');
          if (!confirm('Reject this access request?')) return;
          btn.disabled = true;
          try {
            await api.rejectAccessRequest(id);
            toast.success('Access request rejected');
            list = await api.getAccessRequests();
            rerenderList();
          } catch (err) {
            toast.error(err.message || 'Failed to reject request');
            btn.disabled = false;
          }
        });
      });
    };

    document.getElementById('access-requests-close-btn')?.addEventListener('click', closeBoliModal);
    wire();
  }, 0);
}

export function renderTenantsComponent(container) {
  const tenants = store.tenants || [];
  const symbol = store.settings.currencySymbol || '$';
  const stats = tenantStats || {};

  const totalMrr = Number.isFinite(stats.mrr)
    ? stats.mrr
    : tenants.reduce((sum, t) => sum + (t.mrr || 0), 0);
  const activeCount = stats.active ?? tenants.filter(t => t.status === 'ACTIVE').length;
  const trialCount = stats.trialing ?? tenants.filter(t => t.status === 'TRIALING').length;
  const suspendedCount = stats.suspended ?? tenants.filter(t => t.status === 'SUSPENDED').length;
  const totalOutlets = stats.totalOutlets ?? tenants.reduce((sum, t) => sum + (t.outletsCount || 0), 0);
  const totalTenants = stats.total ?? tenantPagination.total ?? tenants.length;

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ACTIVE': return BoliBadge({ label: '● Active', variant: 'success' });
      case 'TRIALING': return BoliBadge({ label: '⚡ Trialing', variant: 'warning' });
      case 'CANCELLED': return BoliBadge({ label: '✖ Cancelled', variant: 'danger' });
      case 'ARCHIVED': return BoliBadge({ label: '🗄 Archived', variant: 'neutral' });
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
    const hasPendingUpgrade = pendingUpgrades.some(u => u.tenantId === tenant.id);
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
        { html: `${BoliBadge({ label: tenant.plan, variant: 'neutral' })} ${hasPendingUpgrade ? BoliBadge({ label: '● PRO Requested', variant: 'warning' }) : ''}` },
        { html: `<span class="font-black text-slate-900 text-sm">${formatCurrency(tenant.mrr, symbol)} <span class="text-[10px] text-slate-400 font-normal">/mo</span></span>` },
        { html: `<span class="font-bold text-slate-700 text-sm">${tenant.outletsCount || 1} location(s)</span>` },
        { html: getStatusBadge(tenant.status) },
        { html: `<span class="text-xs text-slate-400">${tenant.createdAt}</span>` },
        { align: 'right', html: `
          <div class="flex items-center justify-end gap-2">
            <button data-manage-assets-tenant-id="${tenant.id}" data-tenant-name="${esc(tenant.name)}" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-extrabold text-xs transition border border-emerald-200">
              Domains & Storage
            </button>
            <button data-invite-user-tenant-id="${tenant.id}" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-600 font-extrabold text-xs transition border border-blue-200">
              Invite User ✉️
            </button>
            <button data-switch-tenant-id="${tenant.id}" class="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-600 font-extrabold text-xs transition border border-orange-200">
              Switch Context 🔄
            </button>
            <button data-toggle-tenant-status-id="${tenant.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition">
              ${tenant.status === 'ARCHIVED' ? 'Restore' : tenant.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
            </button>
            ${tenant.status === 'ARCHIVED' ? '' : `
            <button data-archive-tenant-id="${tenant.id}" class="px-3 py-1.5 rounded-xl border border-red-200 hover:bg-red-50 text-red-600 font-semibold text-xs transition">
              Archive
            </button>`}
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
          { label: 'Active Tenants', value: `${activeCount} / ${totalTenants}`, subtext: `● ${activeCount} Paying`, icon: '🏢', trendColor: 'text-emerald-600' },
          { label: 'Trial & Suspended', value: trialCount + suspendedCount, subtext: `${trialCount} Trialing • ${suspendedCount} Suspended`, icon: '⏸️' },
          { label: 'Connected Outlets', value: totalOutlets, subtext: 'Across all tenants', icon: '🏬' }
        ],
        className: 'mb-8'
      })}

      <!-- PENDING PRO UPGRADES (bank-transfer flow) -->
      ${upgradeInboxHtml()}

      <!-- TENANTS DIRECTORY TABLE CARD -->
      ${(() => {
        const page = tenantPagination.page || tenantQuery.page;
        const totalPages = Math.max(tenantPagination.totalPages || 0, 1);
        const filteredTotal = tenantPagination.total ?? tenants.length;
        const start = filteredTotal === 0 ? 0 : (page - 1) * tenantPagination.pageSize + 1;
        const end = Math.min(page * tenantPagination.pageSize, filteredTotal);
        return BoliCard({
          className: 'overflow-hidden',
          content: `
            <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-6 pb-4 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-slate-900">Tenant Accounts Directory</h3>
                <span class="text-xs text-slate-400 font-semibold">Showing ${start}–${end} of ${filteredTotal} tenant(s)</span>
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="tenant-search-input" type="search" value="${esc(tenantQuery.q)}" placeholder="Search name or slug…"
                  class="h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold focus:border-orange-400 focus:outline-none min-w-[180px]" />
                <select id="tenant-status-filter" class="h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold bg-white focus:border-orange-400 focus:outline-none">
                  <option value="">All statuses</option>
                  ${['ACTIVE','TRIALING','SUSPENDED','CANCELLED','ARCHIVED'].map(s =>
                    `<option value="${s}" ${tenantQuery.status === s ? 'selected' : ''}>${s}</option>`
                  ).join('')}
                </select>
                <select id="tenant-plan-filter" class="h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold bg-white focus:border-orange-400 focus:outline-none">
                  <option value="">All plans</option>
                  ${['FREE','LITE','PRO','ENTERPRISE'].map(p =>
                    `<option value="${p}" ${tenantQuery.plan === p ? 'selected' : ''}>${PLAN_LABELS[p]}</option>`
                  ).join('')}
                </select>
                <button id="tenant-search-btn" class="h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-extrabold hover:bg-slate-800 transition">Search</button>
              </div>
            </div>
            ${BoliTable({
              id: 'tenants-table',
              columns,
              rows: tenants,
              renderRow,
              emptyMessage: 'No tenants match this filter.'
            })}
            <div class="flex items-center justify-between gap-3 p-4 border-t border-slate-100">
              <span class="text-xs text-slate-400 font-semibold">Page ${page} of ${totalPages}</span>
              <div class="flex items-center gap-2">
                <button data-tenant-page="prev" ${page <= 1 ? 'disabled' : ''}
                  class="h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition disabled:opacity-40 disabled:cursor-not-allowed">← Prev</button>
                <button data-tenant-page="next" ${page >= totalPages ? 'disabled' : ''}
                  class="h-9 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition disabled:opacity-40 disabled:cursor-not-allowed">Next →</button>
              </div>
            </div>
          `
        });
      })()}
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
        btn.disabled = true;
        try {
          await api.updateTenant(tenantId, { status: newStatus, reason: newStatus === 'SUSPENDED' ? 'manual' : 'reactivated' });
          toast.success(newStatus === 'SUSPENDED' ? `${tenant.name} suspended` : `${tenant.name} reactivated`);
          await syncTenantsFromApi(true);
        } catch (err) {
          toast.error(`API failed: ${err.message}`);
        } finally {
          renderTenantsComponent(container);
        }
      });
    });

    container.querySelectorAll('[data-archive-tenant-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tenantId = btn.getAttribute('data-archive-tenant-id');
        const tenant = tenants.find(t => t.id === tenantId);
        if (!tenant) return;
        if (!confirm(`Archive "${tenant.name}"?\n\nThe workspace will be hidden and permanently deleted after the retention period.`)) return;
        btn.disabled = true;
        try {
          await api.deleteTenant(tenantId);
          toast.success(`${tenant.name} archived`);
          await syncTenantsFromApi(true);
          renderTenantsComponent(container);
        } catch (err) {
          toast.error(err.message || 'Failed to archive tenant');
          btn.disabled = false;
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

    container.querySelectorAll('[data-manage-assets-tenant-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenantId = btn.getAttribute('data-manage-assets-tenant-id');
        const tenantName = btn.getAttribute('data-tenant-name') || '';
        const tenant = tenants.find(t => t.id === tenantId) || { id: tenantId, name: tenantName };
        openDomainsBucketsModal(tenant);
      });
    });

    const reloadTenants = async () => {
      tenantLoading = true;
      await syncTenantsFromApi(true);
      tenantLoading = false;
      renderTenantsComponent(container);
    };

    const applyTenantFilters = () => {
      tenantQuery.q = (document.getElementById('tenant-search-input')?.value || '').trim();
      tenantQuery.status = document.getElementById('tenant-status-filter')?.value || '';
      tenantQuery.plan = document.getElementById('tenant-plan-filter')?.value || '';
      tenantQuery.page = 1;
      reloadTenants();
    };

    document.getElementById('tenant-search-btn')?.addEventListener('click', applyTenantFilters);
    document.getElementById('tenant-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyTenantFilters();
      }
    });
    document.getElementById('tenant-status-filter')?.addEventListener('change', applyTenantFilters);
    document.getElementById('tenant-plan-filter')?.addEventListener('change', applyTenantFilters);

    container.querySelectorAll('[data-tenant-page]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const dir = btn.getAttribute('data-tenant-page');
        const next = dir === 'next' ? tenantQuery.page + 1 : tenantQuery.page - 1;
        if (next < 1 || next > Math.max(tenantPagination.totalPages, 1)) return;
        tenantQuery.page = next;
        await reloadTenants();
      });
    });

    document.getElementById('add-tenant-btn')?.addEventListener('click', () => {
    openNewTenantModal();
  });

  document.getElementById('access-requests-btn')?.addEventListener('click', () => {
    openAccessRequestsModal();
  });

  // Approve a pending PRO upgrade (bank-transfer verified → activate)
  container.querySelectorAll('[data-upgrade-approve]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-upgrade-approve');
      const req = pendingUpgrades.find(u => u.id === id);
      const tenantName = req?.tenant?.name || 'this tenant';
      if (!confirm(`Approve this upgrade and activate PRO for "${tenantName}"?`)) return;
      btn.disabled = true;
      try {
        await api.resolveUpgradeRequest(id, 'approve');
        if (req?.tenantId) store.updateTenant(req.tenantId, { plan: 'Pro', mrr: PLAN_MRR.PRO });
        pendingUpgrades = pendingUpgrades.filter(u => u.id !== id);
        lastUpgradeSync = 0;
        toast.success('Upgrade approved — tenant is now on PRO');
        await syncTenantsFromApi(true);
        renderTenantsComponent(container);
      } catch (err) {
        toast.error(err.message || 'Failed to approve upgrade');
        btn.disabled = false;
      }
    });
  });

  // Reject a pending PRO upgrade (optional reason)
  container.querySelectorAll('[data-upgrade-reject]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-upgrade-reject');
      const req = pendingUpgrades.find(u => u.id === id);
      const tenantName = req?.tenant?.name || 'this tenant';
      if (!confirm(`Reject the PRO upgrade for "${tenantName}"?`)) return;
      const reason = prompt('Reason for rejection (optional):');
      if (reason === null) return;
      btn.disabled = true;
      try {
        await api.resolveUpgradeRequest(id, 'reject', { reason });
        pendingUpgrades = pendingUpgrades.filter(u => u.id !== id);
        lastUpgradeSync = 0;
        toast.success('Upgrade request rejected');
        await syncTenantsFromApi(true);
        renderTenantsComponent(container);
      } catch (err) {
        toast.error(err.message || 'Failed to reject upgrade');
        btn.disabled = false;
      }
    });
  });

  // Refresh tenant directory from API (with local fallback)
  if (!tenantLoading) {
    tenantLoading = true;
    syncTenantsFromApi().then((changed) => {
      tenantLoading = false;
      if (changed) renderTenantsComponent(container);
    });
  }

  // Load pending PRO upgrade requests (bank-transfer flow)
  loadUpgradeRequests(container);
}

async function openNewTenantModal() {
  const planOptions = [
    { value: 'PRO', label: 'Pro ($99/mo)' },
    { value: 'ENTERPRISE', label: 'Enterprise ($299/mo)' },
    { value: 'LITE', label: 'Lite ($29/mo)' },
    { value: 'FREE', label: 'Free Trial ($0/mo)' },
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
            plan,
            owner: { name, email, password },
            outlet: { name: `${name} - Main` },
          }),
        });

        toast.success(`Tenant "${name}" created successfully!`);
        closeBoliModal();
        const mainContent = document.getElementById('main-content');
        if (mainContent) {
          await syncTenantsFromApi(true);
          renderTenantsComponent(mainContent);
        }
        return result;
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

// ── Domains & Buckets management ──────────────────────
function openDomainsBucketsModal(tenant) {
  const state = {
    domains: [],
    buckets: [],
    tab: 'domains',
    loading: true,
  };

  const render = async () => {
    if (state.loading) {
      document.getElementById('dab-body').innerHTML = `
        <div class="py-12 text-center text-sm text-slate-400 font-semibold">Loading...</div>
      `;
    }

    const domainsRows = state.domains.length
      ? state.domains.map(d => `
        <div class="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center text-sm shrink-0">🌐</span>
            <div class="min-w-0">
              <div class="font-bold text-slate-900 text-sm truncate">${esc(d.domain)}</div>
              <div class="text-[10px] text-slate-400">Added ${new Date(d.createdAt).toLocaleDateString()}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button data-del-domain="${d.id}" class="h-8 px-3 rounded-lg text-xs font-bold text-red-500 hover:bg-red-50 transition border border-red-100">Delete</button>
          </div>
        </div>
      `).join('')
      : '<div class="py-8 text-center text-sm text-slate-400 font-semibold">No custom domains added yet.</div>';

    const bucketsRows = state.buckets.length
      ? state.buckets.map(b => {
          const isPublic = b.visibility === 'PUBLIC';
          return `
          <div class="${isPublic ? 'bg-emerald-50/50 border-emerald-200' : 'bg-slate-50/50 border-slate-200'} flex items-center justify-between p-3 rounded-xl border">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-8 h-8 rounded-lg ${isPublic ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'} flex items-center justify-center text-sm shrink-0">🗄️</span>
              <div class="min-w-0">
                <div class="font-bold text-slate-900 text-sm truncate">${esc(b.name)}</div>
                <div class="text-[10px] font-semibold ${isPublic ? 'text-emerald-600' : 'text-slate-400'}">${isPublic ? '● PUBLIC' : '○ PRIVATE'}</div>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button data-toggle-bucket="${b.id}" class="h-8 px-3 rounded-lg text-xs font-bold transition border ${isPublic ? 'border-amber-200 text-amber-600 hover:bg-amber-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'}">
                ${isPublic ? 'Make Private' : 'Make Public'}
              </button>
              <button data-del-bucket="${b.id}" class="h-8 px-3 rounded-lg text-xs font-bold text-red-500 hover:bg-red-50 transition border border-red-100">Delete</button>
            </div>
          </div>
        `;
      }).join('')
      : '<div class="py-8 text-center text-sm text-slate-400 font-semibold">No storage buckets added yet.</div>';

    document.getElementById('dab-body').innerHTML = `
      <!-- Tabs -->
      <div class="flex gap-2 mb-4">
        <button data-dab-tab="domains" class="flex-1 h-10 rounded-xl text-xs font-bold transition ${state.tab === 'domains' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">🌐 Domains (${state.domains.length})</button>
        <button data-dab-tab="buckets" class="flex-1 h-10 rounded-xl text-xs font-bold transition ${state.tab === 'buckets' ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">🗄️ Buckets (${state.buckets.length})</button>
      </div>

      ${state.tab === 'domains' ? `
        <form id="dab-add-domain" class="flex gap-2 mb-4">
          <input id="dab-domain-input" type="text" placeholder="e.g. store.customership.com" class="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold focus:border-orange-400 focus:outline-none" />
          <button type="submit" class="h-10 px-4 bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold rounded-xl transition">Register Domain</button>
        </form>
        <div class="space-y-2">${domainsRows}</div>
      ` : `
        <form id="dab-add-bucket" class="flex gap-2 mb-4">
          <input id="dab-bucket-input" type="text" placeholder="e.g. product-images" class="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold focus:border-orange-400 focus:outline-none" />
          <select id="dab-bucket-vis" class="h-10 px-3 rounded-xl border border-slate-200 text-sm font-semibold bg-white focus:border-orange-400 focus:outline-none">
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </select>
          <button type="submit" class="h-10 px-4 bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold rounded-xl transition">Register Bucket</button>
        </form>
        <div class="space-y-2">${bucketsRows}</div>
      `}
    `;

    document.querySelectorAll('[data-dab-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-dab-tab');
        render();
      });
    });

    const domainForm = document.getElementById('dab-add-domain');
    if (domainForm) {
      domainForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const value = document.getElementById('dab-domain-input').value.trim();
        if (!value) return;
        try {
          await api.addDomain(tenant.id, value);
          toast.success('Domain registered');
          await load();
        } catch (err) {
          toast.error(err.message || 'Failed to add domain');
        }
      });
    }

    const bucketForm = document.getElementById('dab-add-bucket');
    if (bucketForm) {
      bucketForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('dab-bucket-input').value.trim();
        const visibility = document.getElementById('dab-bucket-vis').value;
        if (!name) return;
        try {
          await api.addBucket(tenant.id, name, visibility);
          toast.success('Bucket registered');
          await load();
        } catch (err) {
          toast.error(err.message || 'Failed to add bucket');
        }
      });
    }

    document.querySelectorAll('[data-del-domain]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this domain?')) return;
        try {
          await api.deleteDomain(tenant.id, btn.getAttribute('data-del-domain'));
          toast.success('Domain deleted');
          await load();
        } catch (err) {
          toast.error(err.message || 'Failed to delete domain');
        }
      });
    });

    document.querySelectorAll('[data-del-bucket]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this bucket?')) return;
        try {
          await api.deleteBucket(tenant.id, btn.getAttribute('data-del-bucket'));
          toast.success('Bucket deleted');
          await load();
        } catch (err) {
          toast.error(err.message || 'Failed to delete bucket');
        }
      });
    });

    document.querySelectorAll('[data-toggle-bucket]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-bucket');
        const bucket = state.buckets.find(b => b.id === id);
        if (!bucket) return;
        const next = bucket.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC';
        try {
          await api.setBucketVisibility(tenant.id, id, next);
          toast.success(`Bucket is now ${next === 'PUBLIC' ? 'public' : 'private'}`);
          await load();
        } catch (err) {
          toast.error(err.message || 'Failed to update bucket visibility');
        }
      });
    });
  };

  const load = async () => {
    state.loading = true;
    render();
    try {
      const [domains, buckets] = await Promise.all([
        api.getDomains(tenant.id),
        api.getBuckets(tenant.id),
      ]);
      state.domains = Array.isArray(domains) ? domains : [];
      state.buckets = Array.isArray(buckets) ? buckets : [];
    } catch (err) {
      toast.error(err.message || 'Failed to load domains & buckets');
      state.domains = [];
      state.buckets = [];
    }
    state.loading = false;
    render();
  };

  const content = `
    <div class="mb-1">
      <p class="text-xs text-slate-500 font-semibold">Managing custom domains and storage buckets for:</p>
      <p class="text-sm font-extrabold text-slate-900 mt-0.5">${esc(tenant.name)}</p>
    </div>
    <div class="mt-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-[11px] font-semibold leading-relaxed">
      These entries are records only. DNS, TLS certificates and the actual S3 bucket must be provisioned manually by the platform team.
    </div>
    <div id="dab-body" class="mt-3"></div>
  `;

  openBoliModal({
    id: 'domains-buckets-modal',
    title: 'Domains & Storage (manual provisioning)',
    content,
    size: 'lg',
  });

  load();
}
