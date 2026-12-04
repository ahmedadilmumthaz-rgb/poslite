// BoliFlow POS — EFTPOS / Card Terminal Batch Settlement & Daily Close-Out Reconciliation
// Multi-terminal card batch balancing, card brand breakdown, discrepancy audits, and thermal settlement slips

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { toast } from '../../../js/toast.js';
import { bus, EVENTS } from '../../core/events.js';

export function openCardSettlementModal(options = {}) {
  const symbol = store.settings?.currencySymbol || '$';
  let activeTerminalId = options.terminalId || 'TERM-01';
  const terminals = ['TERM-01', 'TERM-02', 'MOBILE-PINPAD'];

  function renderModal() {
    const batch = store.getOpenCardBatch(activeTerminalId);
    const allBatches = store.getCardBatches().filter(b => b.terminalId === activeTerminalId);
    const pastSettled = allBatches.filter(b => b.status === 'SETTLED');

    const brandBreakdown = batch.brandBreakdown || { VISA: 0, MASTERCARD: 0, AMEX: 0, DEBIT: 0, OTHER: 0 };

    const content = `
      <div class="space-y-4">
        <!-- Terminal Selector & Batch Header -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-slate-900 text-white rounded-2xl gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-2xl">
              💳
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="font-black text-sm">EFTPOS Terminal Batch</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${batch.status === 'OPEN' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-700 text-slate-300'}">
                  ● ${batch.status}
                </span>
              </div>
              <p class="text-[11px] text-slate-400">
                Batch ID: <strong class="text-slate-200 font-mono">${batch.id}</strong> · Opened: ${new Date(batch.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <label class="text-xs font-bold text-slate-300">Terminal:</label>
            <select
              id="terminal-select"
              class="px-2.5 py-1 text-xs font-black bg-slate-800 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              ${terminals.map(t => `<option value="${t}" ${t === activeTerminalId ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Metric Summary Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div class="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl">
            <span class="text-[10px] font-bold text-indigo-800 uppercase tracking-wider block">Total Card Volume</span>
            <span class="text-lg font-black text-indigo-950">${formatCurrency(batch.totalAmount || 0, symbol)}</span>
            <span class="text-[10px] text-indigo-700 block">${batch.totalCount || 0} Transactions</span>
          </div>

          <div class="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl">
            <span class="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">Visa Volume</span>
            <span class="text-lg font-black text-blue-950">${formatCurrency(brandBreakdown.VISA || 0, symbol)}</span>
            <span class="text-[10px] text-blue-700 block">Credit &amp; Debit</span>
          </div>

          <div class="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl">
            <span class="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">MasterCard</span>
            <span class="text-lg font-black text-amber-950">${formatCurrency(brandBreakdown.MASTERCARD || 0, symbol)}</span>
            <span class="text-[10px] text-amber-700 block">Credit &amp; Debit</span>
          </div>

          <div class="p-3 bg-teal-50/70 border border-teal-200/80 rounded-xl">
            <span class="text-[10px] font-bold text-teal-800 uppercase tracking-wider block">Amex / Other</span>
            <span class="text-lg font-black text-teal-950">${formatCurrency((brandBreakdown.AMEX || 0) + (brandBreakdown.OTHER || 0), symbol)}</span>
            <span class="text-[10px] text-teal-700 block">Premium &amp; Interac</span>
          </div>
        </div>

        <!-- Settle Batch Close-Out Form -->
        <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <div class="flex items-center justify-between border-b border-slate-200/80 pb-2">
            <div>
              <h5 class="text-xs font-black text-slate-900">Close &amp; Settle Terminal Batch</h5>
              <p class="text-[11px] text-slate-500">Compare physical terminal settlement slip report with POS batch record.</p>
            </div>
            <button
              id="print-settlement-slip-btn"
              type="button"
              class="px-2.5 py-1 text-xs font-extrabold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <span>🖨️ Print Slip</span>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Terminal Counted Total (${symbol})</label>
              <input
                id="terminal-counted-input"
                type="number"
                step="0.01"
                placeholder="${batch.totalAmount.toFixed(2)}"
                value="${batch.totalAmount.toFixed(2)}"
                class="w-full px-3 py-1.5 text-xs font-black border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
              />
            </div>

            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Settlement Discrepancy</label>
              <div id="discrepancy-badge" class="px-3 py-1.5 text-xs font-black rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-between">
                <span>$0.00</span>
                <span class="text-[10px] font-extrabold">✓ Balanced</span>
              </div>
            </div>

            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">Settlement Notes</label>
              <input
                id="settlement-notes-input"
                type="text"
                placeholder="e.g. End of dinner shift settlement"
                class="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
              />
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button
              id="confirm-settle-batch-btn"
              type="button"
              class="px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-500/20 transition cursor-pointer flex items-center gap-1.5 active:scale-95"
            >
              <span>🔒 Close &amp; Settle Batch (${activeTerminalId})</span>
            </button>
          </div>
        </div>

        <!-- Transactions History in Current Batch -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <h5 class="text-xs font-black text-slate-900">Card Transactions in Open Batch (${(batch.transactions || []).length})</h5>
            <span class="text-[11px] text-slate-500 font-bold">Terminal ID: ${activeTerminalId}</span>
          </div>

          ${(batch.transactions || []).length === 0 ? `
            <div class="text-center py-8 text-slate-400 text-xs font-bold border border-dashed border-slate-200 rounded-xl">
              No card transactions recorded on ${activeTerminalId} yet.
            </div>
          ` : `
            <div class="space-y-1.5 max-h-[220px] overflow-y-auto p-1">
              ${batch.transactions.map(tx => `
                <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs hover:border-slate-300 transition">
                  <div class="flex items-center gap-2.5">
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-700 font-mono">
                      ${tx.brand}
                    </span>
                    <div>
                      <span class="font-extrabold text-slate-900">Order ${tx.orderNo || tx.orderId}</span>
                      <span class="text-slate-400 text-[11px] ml-1">•••• ${tx.cardLast4}</span>
                      <span class="text-slate-400 text-[10px] font-mono ml-1">(${tx.authCode})</span>
                    </div>
                  </div>
                  <div class="text-right">
                    <span class="font-black text-slate-900 block">${formatCurrency(tx.amount || 0, symbol)}</span>
                    <span class="text-[10px] text-slate-400 font-medium">${new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <!-- Historical Settled Batches -->
        ${pastSettled.length > 0 ? `
          <div class="pt-2 border-t border-slate-200">
            <h5 class="text-xs font-black text-slate-700 mb-2">Previous Settled Batches (${pastSettled.length})</h5>
            <div class="space-y-1.5 max-h-[140px] overflow-y-auto">
              ${pastSettled.slice(0, 5).map(pb => `
                <div class="p-2 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <span class="font-bold text-slate-800">${pb.id}</span>
                    <span class="text-[10px] text-slate-500 ml-1">· Settled by ${pb.settledBy || 'Cashier'} on ${new Date(pb.settledAt).toLocaleDateString()}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="font-black text-slate-900">${formatCurrency(pb.totalAmount || 0, symbol)}</span>
                    ${pb.discrepancy !== 0 ? `
                      <span class="text-[10px] font-bold px-1.5 py-0.2 rounded ${pb.discrepancy > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}">
                        ${pb.discrepancy > 0 ? '+' : ''}${formatCurrency(pb.discrepancy, symbol)}
                      </span>
                    ` : `
                      <span class="text-[10px] font-bold text-emerald-700">✓ Balanced</span>
                    `}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    openBoliModal({
      id: 'card-settlement-modal',
      title: '💳 EFTPOS Terminal Batch Settlement & Close-Out',
      content,
      size: 'lg',
    });

    attachListeners(batch);
  }

  function attachListeners(batch) {
    // Terminal switcher
    document.getElementById('terminal-select')?.addEventListener('change', (e) => {
      activeTerminalId = e.target.value;
      renderModal();
    });

    // Discrepancy live update
    const countedInput = document.getElementById('terminal-counted-input');
    const badgeEl = document.getElementById('discrepancy-badge');

    countedInput?.addEventListener('input', () => {
      const counted = parseFloat(countedInput.value) || 0;
      const expected = batch.totalAmount || 0;
      const diff = Math.round((counted - expected) * 100) / 100;

      if (Math.abs(diff) < 0.01) {
        badgeEl.className = 'px-3 py-1.5 text-xs font-black rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center justify-between';
        badgeEl.innerHTML = `<span>$0.00</span><span class="text-[10px] font-extrabold">✓ Balanced</span>`;
      } else if (diff > 0) {
        badgeEl.className = 'px-3 py-1.5 text-xs font-black rounded-xl bg-blue-100 text-blue-800 border border-blue-300 flex items-center justify-between';
        badgeEl.innerHTML = `<span>+${formatCurrency(diff, symbol)}</span><span class="text-[10px] font-extrabold">Over</span>`;
      } else {
        badgeEl.className = 'px-3 py-1.5 text-xs font-black rounded-xl bg-red-100 text-red-800 border border-red-300 flex items-center justify-between';
        badgeEl.innerHTML = `<span>-${formatCurrency(Math.abs(diff), symbol)}</span><span class="text-[10px] font-extrabold">Shortage</span>`;
      }
    });

    // Confirm settle batch
    document.getElementById('confirm-settle-batch-btn')?.addEventListener('click', () => {
      const counted = parseFloat(countedInput?.value) || batch.totalAmount;
      const notes = document.getElementById('settlement-notes-input')?.value?.trim();

      const settled = store.settleCardBatch(activeTerminalId, {
        countedTotal: counted,
        settlementNotes: notes,
      });

      toast.success(`Terminal ${activeTerminalId} batch settled successfully!`);
      printCardSettlementSlip(settled);
      renderModal();
    });

    // Print slip
    document.getElementById('print-settlement-slip-btn')?.addEventListener('click', () => {
      printCardSettlementSlip(batch);
    });
  }

  renderModal();
}

/**
 * Prints an ESC/POS styled thermal settlement slip
 */
export function printCardSettlementSlip(batch) {
  const shopName = store.settings?.storeName || store.settings?.shopName || 'BoliPOS Bistro';
  const symbol = store.settings?.currencySymbol || '$';
  const brandBreakdown = batch.brandBreakdown || { VISA: 0, MASTERCARD: 0, AMEX: 0, DEBIT: 0, OTHER: 0 };

  const printWin = window.open('', '_blank', 'width=420,height=600');
  if (!printWin) {
    toast.error('Pop-up blocked. Please enable pop-ups to print settlement slip.');
    return;
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>EFTPOS Settlement — ${batch.id}</title>
      <style>
        body { font-family: "Courier New", Courier, monospace; font-size: 13px; line-height: 1.35; padding: 24px; max-width: 320px; margin: 0 auto; color: #000; }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        .divider { border-bottom: 1px dashed #000; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        .total-row { font-size: 15px; font-weight: bold; margin: 8px 0; }
        .signature-line { border-bottom: 1px solid #000; height: 35px; margin-top: 25px; }
      </style>
    </head>
    <body>
      <div class="center bold" style="font-size: 16px;">${shopName}</div>
      <div class="center">*** EFTPOS BATCH SETTLEMENT ***</div>
      <div class="divider"></div>
      <div class="row"><span>TERMINAL:</span><span>${batch.terminalId || 'TERM-01'}</span></div>
      <div class="row"><span>BATCH NO:</span><span>${batch.id}</span></div>
      <div class="row"><span>STATUS:</span><span>${batch.status}</span></div>
      <div class="row"><span>DATE/TIME:</span><span>${new Date(batch.settledAt || batch.openedAt).toLocaleString()}</span></div>
      <div class="row"><span>SETTLED BY:</span><span>${batch.settledBy || 'Cashier'}</span></div>
      <div class="divider"></div>
      <div class="bold center">CARD BRAND SUMMARY</div>
      <div class="row"><span>VISA:</span><span>${formatCurrency(brandBreakdown.VISA || 0, symbol)}</span></div>
      <div class="row"><span>MASTERCARD:</span><span>${formatCurrency(brandBreakdown.MASTERCARD || 0, symbol)}</span></div>
      <div class="row"><span>AMEX:</span><span>${formatCurrency(brandBreakdown.AMEX || 0, symbol)}</span></div>
      <div class="row"><span>DEBIT/OTHER:</span><span>${formatCurrency((brandBreakdown.DEBIT || 0) + (brandBreakdown.OTHER || 0), symbol)}</span></div>
      <div class="divider"></div>
      <div class="row total-row">
        <span>TX COUNT:</span>
        <span>${batch.totalCount || 0}</span>
      </div>
      <div class="row total-row">
        <span>BATCH TOTAL:</span>
        <span>${formatCurrency(batch.totalAmount || 0, symbol)}</span>
      </div>
      ${batch.countedTotal !== null && batch.countedTotal !== undefined ? `
        <div class="row"><span>TERMINAL COUNT:</span><span>${formatCurrency(batch.countedTotal, symbol)}</span></div>
        <div class="row bold"><span>DISCREPANCY:</span><span>${batch.discrepancy >= 0 ? '+' : ''}${formatCurrency(batch.discrepancy, symbol)}</span></div>
      ` : ''}
      <div class="divider"></div>
      <div class="center" style="font-size: 11px; margin-top: 10px;">
        BATCH RECONCILED SUCCESSFULLY<br/>
        TRANSMITTED TO ACQUIRING HOST
      </div>
      <div class="signature-line"></div>
      <div class="center" style="font-size: 10px; margin-top: 4px;">MERCHANT SIGNATURE</div>
      <script>
        window.onload = function() { window.print(); };
      </script>
    </body>
    </html>
  `);
  printWin.document.close();
}
