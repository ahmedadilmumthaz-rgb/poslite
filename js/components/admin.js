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

        <div id="health-overall" class="mb-6"></div>
        <div id="health-checks" class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6"></div>
        <div id="health-system" class="mb-6"></div>
      </div>
    </div>
  `;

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

  await loadHealth();
}
