// BoliFlow POS — Admin System Health Dashboard
// Hidden page at /admin/system for operational monitoring

import { api } from '../api-client.js';
import { toast } from '../toast.js';

export async function renderAdminDashboard(container) {
  container.innerHTML = `
    <div class="flex-1 overflow-y-auto p-6">
      <div class="max-w-4xl mx-auto">
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-2xl font-black text-slate-900">System Health</h1>
            <p class="text-sm text-slate-500 mt-1">BoliFlow Operational Dashboard & Service Diagnostics</p>
          </div>
          <div class="flex items-center gap-2">
            <button id="send-test-email-btn" class="h-10 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-sm rounded-xl transition flex items-center gap-1.5 cursor-pointer">
              <span>✉️</span> Test Mailgun Email
            </button>
            <button id="refresh-health" class="h-10 px-4 bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm rounded-xl transition cursor-pointer">
              Refresh
            </button>
          </div>
        </div>

        <div id="upgrade-requests" class="mb-6"></div>
        <div id="health-overall" class="mb-6"></div>
        <div id="health-checks" class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6"></div>
        <div id="health-system" class="mb-6"></div>
      </div>
    </div>
  `;

  const upgradeSection = document.getElementById('upgrade-requests');
  let upgradeStatus = 'PENDING';

  const renderUpgradeRequests = async () => {
    if (!upgradeSection) return;
    try {
      const requests = await api.getUpgradeRequests(upgradeStatus);

      const tabs = [
        { id: 'PENDING', label: 'Pending' },
        { id: 'APPROVED', label: 'Approved' },
        { id: 'REJECTED', label: 'Rejected' },
      ].map(t => `
        <button data-upgrade-tab="${t.id}" class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${upgradeStatus === t.id ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${t.label}</button>
      `).join('');

      const rows = requests.length
        ? requests.map(r => {
            const isImage = !r.receiptUrl || r.receiptUrl.startsWith('data:') || /\.(png|jpe?g|webp|gif)(\?|$)/.test(r.receiptUrl);
            const receiptHtml = r.receiptUrl
              ? `<a href="${r.receiptUrl}" target="_blank" rel="noopener" class="text-emerald-600 font-bold text-xs underline">${isImage ? '🖼 Receipt' : '📄 Receipt (PDF)'}</a>`
              : '<span class="text-xs text-slate-300 font-bold">—</span>';
            return `
              <div class="border border-slate-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-bold text-slate-800 truncate">${r.tenant?.name || 'Unknown tenant'}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 font-bold border border-orange-100">PRO · $${Number(r.priceMonthly).toFixed(2)}/mo</span>
                  </div>
                  <p class="text-[11px] text-slate-500 mt-1">${new Date(r.createdAt).toLocaleString()} · ${r.outletCount} outlet(s) · Ref <code class="bg-slate-100 px-1 py-0.5 rounded text-slate-700">${r.paymentReference}</code></p>
                  ${r.resolutionNote ? `<p class="text-[11px] text-slate-400 mt-1">Note: ${r.resolutionNote}</p>` : ''}
                </div>
                <div class="flex items-center gap-2">
                  ${receiptHtml}
                  ${upgradeStatus === 'PENDING' ? `
                    <button data-approve-upgrade="${r.id}" class="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition">Approve</button>
                    <button data-reject-upgrade="${r.id}" class="h-8 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold border border-red-100 transition">Reject</button>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')
        : `<div class="bg-slate-50 border border-slate-100 rounded-2xl p-6 text-center text-sm text-slate-400 font-semibold">No ${upgradeStatus.toLowerCase()} upgrade requests</div>`;

      upgradeSection.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-5">
          <div class="flex items-center justify-between flex-wrap gap-3 mb-3">
            <div>
              <h3 class="font-bold text-slate-800">Upgrade Requests</h3>
              <p class="text-[11px] text-slate-400">Bank-transfer PRO upgrades awaiting review</p>
            </div>
            <div class="flex gap-1">${tabs}</div>
          </div>
          <div class="space-y-2">${rows}</div>
        </div>
      `;

      upgradeSection.querySelectorAll('[data-upgrade-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          upgradeStatus = btn.dataset.upgradeTab;
          renderUpgradeRequests();
        });
      });

      upgradeSection.querySelectorAll('[data-approve-upgrade]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Approve this upgrade and activate PRO for the tenant?')) return;
          try {
            await api.resolveUpgradeRequest(btn.dataset.approveUpgrade, 'approve');
            toast.success('Upgrade approved — tenant is now on PRO');
            renderUpgradeRequests();
          } catch (err) {
            toast.error(err.message);
          }
        });
      });

      upgradeSection.querySelectorAll('[data-reject-upgrade]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const reason = prompt('Reason for rejection (optional):');
          if (reason === null) return;
          try {
            await api.resolveUpgradeRequest(btn.dataset.rejectUpgrade, 'reject', { reason });
            toast.success('Upgrade request rejected');
            renderUpgradeRequests();
          } catch (err) {
            toast.error(err.message);
          }
        });
      });
    } catch (err) {
      upgradeSection.innerHTML = `<div class="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 class="font-bold text-slate-800 mb-2">Upgrade Requests</h3>
        <div class="bg-red-50 border border-red-200 rounded-2xl p-4 text-center text-sm text-red-600 font-semibold">Failed to load upgrade requests</div>
      </div>`;
    }
  };

  const loadHealth = async () => {
    try {
      const data = await api.request('/admin/system');
      renderOverall(data);
      renderChecks(data.checks);
      renderSystemInfo(data.system);
    } catch (err) {
      container.querySelector('#health-overall').innerHTML = `
        <div class="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
          <p class="text-red-600 font-bold">Failed to load system health</p>
          <p class="text-red-500 text-sm mt-1">${err.message}</p>
        </div>
      `;
    }
  };

  const renderOverall = (data) => {
    const colors = {
      healthy: 'bg-emerald-50 border-emerald-200',
      degraded: 'bg-amber-50 border-amber-200',
      down: 'bg-red-50 border-red-200',
    };
    const textColors = {
      healthy: 'text-emerald-700',
      degraded: 'text-amber-700',
      down: 'text-red-700',
    };

    container.querySelector('#health-overall').innerHTML = `
      <div class="${colors[data.status]} border rounded-2xl p-6 flex items-center justify-between">
        <div>
          <h2 class="${textColors[data.status]} text-lg font-extrabold capitalize">${data.status}</h2>
          <p class="text-sm text-slate-500 mt-1">Last checked: ${new Date(data.timestamp).toLocaleString()} • ${data.checkDurationMs}ms</p>
        </div>
        <div class="text-4xl">${data.status === 'healthy' ? '✓' : data.status === 'degraded' ? '⚠' : '✕'}</div>
      </div>
    `;
  };

  const renderChecks = (checks) => {
    const statusDot = (s) => s === 'healthy' ? 'bg-emerald-500' : s === 'degraded' ? 'bg-amber-500' : 'bg-red-500';
    const statusBg = (s) => s === 'healthy' ? 'bg-emerald-50 border-emerald-100' : s === 'degraded' ? 'bg-amber-50 border-amber-100' : 'bg-red-50 border-red-100';

    container.querySelector('#health-checks').innerHTML = checks.map(c => `
      <div class="${statusBg(c.status)} border rounded-2xl p-5">
        <div class="flex items-center gap-3 mb-3">
          <span class="w-3 h-3 rounded-full ${statusDot(c.status)}"></span>
          <h3 class="font-bold text-slate-800">${c.name}</h3>
          ${c.latencyMs !== undefined ? `<span class="text-xs text-slate-400 ml-auto">${c.latencyMs}ms</span>` : ''}
        </div>
        <p class="text-sm text-slate-600">${c.message}</p>
        ${c.details ? `
          <div class="mt-3 flex flex-wrap gap-2">
            ${Object.entries(c.details).map(([k, v]) => `
              <span class="text-[11px] bg-white/80 px-2 py-1 rounded-lg font-semibold text-slate-600 border border-slate-100">${k}: ${v}</span>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `).join('');
  };

  const renderSystemInfo = (sys) => {
    container.querySelector('#health-system').innerHTML = `
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-5">
        <h3 class="font-bold text-slate-800 mb-3">System Info</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <span class="text-[11px] text-slate-400 font-semibold">Node</span>
            <p class="text-sm font-bold text-slate-700">${sys.nodeVersion}</p>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 font-semibold">Platform</span>
            <p class="text-sm font-bold text-slate-700">${sys.platform}</p>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 font-semibold">Uptime</span>
            <p class="text-sm font-bold text-slate-700">${Math.floor(sys.uptime / 3600)}h ${Math.floor((sys.uptime % 3600) / 60)}m</p>
          </div>
          <div>
            <span class="text-[11px] text-slate-400 font-semibold">Memory (Heap)</span>
            <p class="text-sm font-bold text-slate-700">${sys.memoryUsage.heapUsed}MB / ${sys.memoryUsage.heapTotal}MB</p>
          </div>
        </div>
      </div>
    `;
  };

  document.getElementById('refresh-health')?.addEventListener('click', loadHealth);

  document.getElementById('send-test-email-btn')?.addEventListener('click', async () => {
    const targetEmail = prompt('Enter recipient email address for Mailgun test:', 'admin@demo.com');
    if (!targetEmail) return;

    const btn = document.getElementById('send-test-email-btn');
    if (btn) {
      btn.textContent = '⏳ Sending...';
      btn.disabled = true;
    }

    try {
      const res = await api.request('/admin/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: targetEmail.trim() }),
      });

      if (res && res.success) {
        toast.success(`Mailgun test email sent successfully to ${targetEmail}! 🎉`);
      } else {
        toast.warning(`Mailgun response: ${res.error || 'Check server logs'}`);
      }
    } catch (err) {
      toast.error(`Test email failed: ${err.message}`);
    } finally {
      if (btn) {
        btn.innerHTML = '<span>✉️</span> Test Mailgun Email';
        btn.disabled = false;
      }
    }
  });

  await renderUpgradeRequests();
  await loadHealth();
}
