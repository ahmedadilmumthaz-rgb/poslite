// BoliFlow POS — Offline-to-Cloud Sync Diagnostics & Health Center
// Inspects real-time connection latency, pending mutation queue, and storage usage

import { syncEngine } from '../../../js/sync-engine.js';
import { store } from '../../../js/store.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { BoliButton } from '../../ui/button.js';
import { toast } from '../../../js/toast.js';

export async function openSyncDiagnosticsModal() {
  const diag = await syncEngine.getDiagnostics();
  renderModal(diag);

  async function renderModal(data) {
    const isOnline = data.isOnline;
    const ping = data.pingMs;
    const pendingCount = data.pendingCount;
    const storage = data.storage || { usageMB: 1, quotaMB: 1000, percent: 1 };
    const pendingActions = data.pendingActions || [];

    const content = `
      <div class="space-y-5">
        <!-- Live Connection & Latency Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="p-4 rounded-2xl border ${isOnline ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950' : 'bg-red-50/70 border-red-200 text-red-950'}">
            <div class="text-[10px] font-black uppercase tracking-wider opacity-70">Cloud Network State</div>
            <div class="flex items-center gap-2 mt-1">
              <span class="w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}"></span>
              <span class="font-extrabold text-sm">${isOnline ? 'Online & Connected' : 'Terminal Offline'}</span>
            </div>
            <div class="text-[11px] mt-1 opacity-80">${isOnline ? 'API service reachable' : 'Running on local IndexedDB'}</div>
          </div>

          <div class="p-4 rounded-2xl border bg-slate-50 border-slate-200 text-slate-900">
            <div class="text-[10px] font-black uppercase tracking-wider text-slate-400">Server Ping Latency</div>
            <div class="flex items-center gap-1.5 mt-1">
              <span class="text-base">⚡</span>
              <span class="font-extrabold text-sm ${ping != null ? 'text-slate-900' : 'text-slate-400'}">
                ${ping != null ? `${ping} ms` : 'Unreachable'}
              </span>
            </div>
            <div class="text-[11px] text-slate-400 mt-1">Round-trip to /api/health</div>
          </div>

          <div class="p-4 rounded-2xl border ${pendingCount > 0 ? 'bg-amber-50/70 border-amber-200 text-amber-950' : 'bg-slate-50 border-slate-200 text-slate-900'}">
            <div class="text-[10px] font-black uppercase tracking-wider opacity-70">Outbox Queue</div>
            <div class="flex items-center gap-1.5 mt-1">
              <span class="text-base">${pendingCount > 0 ? '⏳' : '✔'}</span>
              <span class="font-extrabold text-sm">${pendingCount} Pending Action${pendingCount === 1 ? '' : 's'}</span>
            </div>
            <div class="text-[11px] opacity-80 mt-1">${pendingCount > 0 ? 'Awaiting cloud flush' : 'Queue fully synced'}</div>
          </div>
        </div>

        <!-- Local IndexedDB Storage Footprint -->
        <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
          <div class="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Terminal IndexedDB Storage Usage</span>
            <span class="font-mono text-slate-500">${storage.usageMB} MB / ${storage.quotaMB} MB (${storage.percent}%)</span>
          </div>
          <div class="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
            <div class="bg-orange-500 h-full rounded-full transition-all duration-300" style="width: ${Math.max(2, storage.percent)}%"></div>
          </div>
          <p class="text-[11px] text-slate-400">Products, offline orders, customers, and inventory data are persisted locally for high performance.</p>
        </div>

        <!-- Pending Actions Table -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs font-black uppercase tracking-wider text-slate-700">Pending Sync Queue Items</h3>
            <span class="text-[11px] text-slate-400 font-semibold">${pendingActions.length} item(s)</span>
          </div>

          <div class="border border-slate-200 rounded-2xl overflow-hidden bg-white max-h-52 overflow-y-auto">
            ${pendingActions.length === 0 ? `
              <div class="py-10 text-center text-slate-400 text-xs font-semibold">
                <span class="text-xl block mb-1">✨</span>
                All terminal mutations have synced to the cloud. Zero pending operations.
              </div>
            ` : `
              <div class="divide-y divide-slate-100">
                <div class="grid grid-cols-12 gap-2 px-3 py-2 bg-slate-100/70 text-[10px] font-black uppercase text-slate-500">
                  <div class="col-span-4">Operation</div>
                  <div class="col-span-5">Target ID / Details</div>
                  <div class="col-span-3 text-right">Retries &amp; Status</div>
                </div>
                ${pendingActions.map(action => `
                  <div class="grid grid-cols-12 gap-2 px-3 py-2 text-xs items-center hover:bg-slate-50">
                    <div class="col-span-4 font-mono font-bold text-[11px] text-slate-800">
                      ${action.type}
                    </div>
                    <div class="col-span-5 text-slate-500 truncate text-[11px]">
                      ${action.payload?.id || action.payload?.name || action.id}
                    </div>
                    <div class="col-span-3 text-right text-[11px]">
                      ${action.retryCount ? `
                        <span class="text-amber-600 font-bold">${action.retryCount} retries</span>
                      ` : `
                        <span class="text-slate-400">Ready</span>
                      `}
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    const footer = `
      <div class="flex items-center justify-between w-full">
        <button id="close-diag-btn" type="button" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer">
          Close
        </button>
        <div class="flex items-center gap-2">
          <button
            id="refetch-cloud-btn"
            type="button"
            class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            title="Download fresh catalog, orders, and settings from cloud"
          >
            <span>📥</span>
            <span>Re-pull Cloud Master</span>
          </button>
          <button
            id="force-sync-btn"
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-orange-500/20"
          >
            <span>⚡</span>
            <span>Force Sync Now</span>
          </button>
        </div>
      </div>
    `;

    openBoliModalWithFooter({
      id: 'sync-diagnostics-modal',
      title: '⚡ Cloud Sync & Diagnostics Center',
      content,
      footer,
      size: 'lg'
    });

    document.getElementById('close-diag-btn')?.addEventListener('click', () => {
      closeBoliModal();
    });

    document.getElementById('force-sync-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('force-sync-btn');
      if (btn) btn.textContent = 'Syncing...';
      try {
        const res = await syncEngine.syncNow();
        toast.success(`Sync complete: ${res.synced} synced, ${res.failed} failed.`);
        const updated = await syncEngine.getDiagnostics();
        renderModal(updated);
      } catch (err) {
        toast.error('Sync failed');
      }
    });

    document.getElementById('refetch-cloud-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('refetch-cloud-btn');
      if (btn) btn.textContent = 'Re-pulling...';
      try {
        await store.syncFromApi();
        toast.success('Successfully re-pulled latest catalog and data from cloud!');
        const updated = await syncEngine.getDiagnostics();
        renderModal(updated);
      } catch (err) {
        toast.error('Re-pull failed');
      }
    });
  }
}
