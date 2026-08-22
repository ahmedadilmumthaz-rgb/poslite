import { formatCurrency, formatDate } from './formatters.js';
import { store } from '../store.js';

export function renderReceiptHtml(order) {
  const settings = store.settings;
  const symbol = settings.currencySymbol || '$';
  
  const itemsHtml = order.items.map(item => `
    <div class="py-1.5 border-b border-dashed border-slate-200 text-xs">
      <div class="flex justify-between items-start">
        <div class="flex-1 pr-2">
          <div class="font-bold text-slate-800">${item.qty}x ${item.name}</div>
          ${item.modifiers && item.modifiers.length > 0 ? `
            <div class="text-[10px] text-amber-900 font-medium mt-0.5">
              ${item.modifiers.map(m => `+ ${m.name}`).join(', ')}
            </div>
          ` : ''}
          ${item.prepNotes ? `<div class="text-[10px] text-orange-600 italic">"${item.prepNotes}"</div>` : ''}
        </div>
        <div class="font-extrabold text-slate-900">${formatCurrency(item.total, symbol)}</div>
      </div>
    </div>
  `).join('');

  return `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto font-mono text-sm">
      <!-- Header -->
      <div class="text-center pb-4 border-b border-dashed border-slate-300">
        <div class="text-xl font-extrabold tracking-wider uppercase text-slate-900 mb-1">${settings.shopName}</div>
        <div class="text-xs text-slate-500">${settings.shopAddress}</div>
        <div class="text-xs text-slate-500">Tel: ${settings.shopPhone}</div>
        <div class="text-xs font-black text-orange-600 mt-2 bg-orange-50 py-1 px-3 rounded-full inline-block uppercase tracking-wider">
          ${order.orderType === 'DINE_IN' ? '🍽️ Dine-In Order' : order.orderType === 'DELIVERY' ? '🛵 Delivery Express' : '🛍️ Takeout Order'}
        </div>
      </div>

      <!-- Metadata -->
      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1 text-slate-600">
        <div class="flex justify-between">
          <span>Order ID:</span>
          <span class="font-bold text-slate-900">${order.id}</span>
        </div>
        <div class="flex justify-between">
          <span>Date:</span>
          <span>${formatDate(order.timestamp)}</span>
        </div>
        <div class="flex justify-between">
          <span>Customer:</span>
          <span class="font-medium">${order.customerName || 'Walk-in'}</span>
        </div>
        ${order.customerPhone ? `
          <div class="flex justify-between">
            <span>Phone:</span>
            <span class="font-bold">${order.customerPhone}</span>
          </div>
        ` : ''}
        <div class="flex justify-between">
          <span>Register:</span>
          <span>${order.counterName || settings.counterName}</span>
        </div>
      </div>

      <!-- Items Table Header -->
      <div class="py-2 text-xs font-bold uppercase text-slate-400 border-b border-slate-200 flex justify-between">
        <span>Items & Add-ons</span>
        <span>Amount</span>
      </div>

      <!-- Item Rows -->
      <div class="py-1">
        ${itemsHtml}
      </div>

      <!-- Totals Summary -->
      <div class="py-3 border-t border-b border-dashed border-slate-300 space-y-1.5 text-xs">
        <div class="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span>${formatCurrency(order.subtotal, symbol)}</span>
        </div>
        ${order.discount > 0 ? `
          <div class="flex justify-between text-red-500 font-medium">
            <span>Discount</span>
            <span>-${formatCurrency(order.discount, symbol)}</span>
          </div>
        ` : ''}
        <div class="flex justify-between text-slate-600">
          <span>Tax (${settings.taxRate}%)</span>
          <span>${formatCurrency(order.tax, symbol)}</span>
        </div>
        <div class="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
          <span>TOTAL</span>
          <span>${formatCurrency(order.total, symbol)}</span>
        </div>
      </div>

      <!-- Payment Breakdown -->
      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1 text-slate-600">
        <div class="flex justify-between">
          <span>Payment Method:</span>
          <span class="font-bold uppercase text-slate-800">${order.paymentMethod}</span>
        </div>
        ${order.amountTendered !== undefined ? `
          <div class="flex justify-between">
            <span>Tendered:</span>
            <span>${formatCurrency(order.amountTendered, symbol)}</span>
          </div>
          <div class="flex justify-between font-bold text-slate-900">
            <span>Change Returned:</span>
            <span>${formatCurrency(order.change, symbol)}</span>
          </div>
        ` : ''}
      </div>

      <!-- Barcode / QR Simulation -->
      <div class="pt-4 text-center">
        <div class="font-barcode text-3xl tracking-widest text-slate-800 select-none">
          ||||| | |||| ||| |||| | |||
        </div>
        <div class="text-[10px] text-slate-400 mt-1 uppercase">${order.id}</div>
        <div class="text-xs text-slate-500 mt-3 italic font-sans">${settings.receiptFooter || 'Powered by BoliFlow with ♥'}</div>
      </div>
    </div>
  `;
}

export function renderKotHtml(order) {
  const itemsHtml = order.items.map(item => `
    <div class="py-2 border-b-2 border-slate-900 text-sm">
      <div class="flex justify-between items-start font-black text-slate-950 text-base">
        <span>${item.qty}x ${item.name}</span>
      </div>
      ${item.modifiers && item.modifiers.length > 0 ? `
        <div class="text-xs font-bold text-slate-900 bg-amber-100 p-1.5 rounded-lg mt-1 border border-amber-300">
          ${item.modifiers.map(m => `⚡ ${m.name}`).join('<br/>')}
        </div>
      ` : ''}
      ${item.prepNotes ? `
        <div class="text-xs font-extrabold text-orange-600 italic mt-1">
          📝 "${item.prepNotes}"
        </div>
      ` : ''}
    </div>
  `).join('');

  return `
    <div class="kot-ticket bg-white text-slate-900 p-6 rounded-2xl shadow-lg border-4 border-slate-900 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-3 border-b-2 border-slate-900">
        <div class="text-2xl font-black uppercase text-slate-950 tracking-wider">*** KITCHEN TICKET ***</div>
        <div class="text-xs font-bold text-slate-700 mt-1">MODE: ${order.orderType || 'TAKEOUT'}</div>
      </div>

      <div class="py-3 border-b-2 border-slate-900 text-xs font-bold space-y-1">
        <div class="flex justify-between text-base">
          <span>Ticket #:</span>
          <span class="font-black text-slate-950">${order.id}</span>
        </div>
        <div class="flex justify-between">
          <span>Customer:</span>
          <span>${order.customerName || 'Takeout'}</span>
        </div>
        <div class="flex justify-between text-slate-500">
          <span>Time:</span>
          <span>${formatDate(order.timestamp)}</span>
        </div>
      </div>

      <div class="py-2 font-black uppercase text-xs text-slate-500 border-b border-slate-300">
        Item Instructions
      </div>

      <div>
        ${itemsHtml}
      </div>

      <div class="pt-4 text-center text-xs font-black uppercase text-slate-500">
        *** BARISTA / KITCHEN COPY ***
      </div>
    </div>
  `;
}

export function openReceiptModal(order) {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  let currentTab = 'customer'; // 'customer' or 'kot'

  // Inject thermal print CSS if not already present
  if (!document.getElementById('thermal-print-css')) {
    const style = document.createElement('style');
    style.id = 'thermal-print-css';
    style.textContent = `
      @media print {
        body * { visibility: hidden !important; }
        #printable-receipt-area, #printable-receipt-area * { visibility: visible !important; }
        #printable-receipt-area {
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          width: 80mm !important;
          margin: 0 !important;
          padding: 2mm !important;
          background: white !important;
          box-shadow: none !important;
          border: none !important;
          border-radius: 0 !important;
          max-height: none !important;
          overflow: visible !important;
        }
        .thermal-receipt {
          width: 80mm !important;
          max-width: 80mm !important;
          min-width: 80mm !important;
          padding: 2mm 3mm !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          font-size: 11px !important;
          line-height: 1.3 !important;
          color: #000 !important;
          background: white !important;
        }
        .thermal-receipt .text-xl { font-size: 14px !important; }
        .thermal-receipt .text-base { font-size: 12px !important; }
        .thermal-receipt .text-xs { font-size: 9px !important; }
        .thermal-receipt .text-\[10px\] { font-size: 8px !important; }
        .thermal-receipt .pb-4 { padding-bottom: 2mm !important; }
        .thermal-receipt .py-1 { padding-top: 1mm !important; padding-bottom: 1mm !important; }
        .thermal-receipt .py-1\.5 { padding-top: 1mm !important; padding-bottom: 1mm !important; }
        .thermal-receipt .py-2 { padding-top: 1.5mm !important; padding-bottom: 1.5mm !important; }
        .thermal-receipt .py-3 { padding-top: 2mm !important; padding-bottom: 2mm !important; }
        .thermal-receipt .py-4 { padding-top: 2mm !important; padding-bottom: 2mm !important; }
        .thermal-receipt .pt-4 { padding-top: 2mm !important; }
        .thermal-receipt .p-6 { padding: 2mm 3mm !important; }
        .thermal-receipt .rounded-2xl { border-radius: 0 !important; }
        .thermal-receipt .shadow-lg { box-shadow: none !important; }
        .thermal-receipt .border { border: none !important; }
        .thermal-receipt .border-dashed { border-style: none !important; }
        .thermal-receipt .inline-block { display: inline !important; }
        .thermal-receipt .mb-1 { margin-bottom: 0.5mm !important; }
        .thermal-receipt .mt-1 { margin-top: 0.5mm !important; }
        .thermal-receipt .mt-2 { margin-top: 1mm !important; }
        .thermal-receipt .mt-3 { margin-top: 1.5mm !important; }
        .thermal-receipt .pt-2 { padding-top: 1.5mm !important; }
        .thermal-receipt .py-1\.5 > .flex { gap: 1mm !important; }
        .thermal-receipt .bg-orange-50 { background: transparent !important; }
        .thermal-receipt .py-1\.5 { border-bottom: 0.5px dashed #999 !important; }
      }
    `;
    document.head.appendChild(style);
  }

  const renderModal = () => `
    <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div class="bg-slate-100 rounded-3xl p-6 max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl animate-scale-up">
        <!-- Header -->
        <div class="flex items-center justify-between pb-4 border-b border-slate-200">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold">
              🧾
            </div>
            <div>
              <h3 class="font-bold text-slate-900">Receipt</h3>
              <p class="text-xs text-slate-500">Order ${order.id}</p>
            </div>
          </div>
          <button id="close-receipt-btn" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-500 transition">✕</button>
        </div>

        <!-- Ticket Type Tabs -->
        <div class="flex gap-2 my-3 p-1 bg-slate-200/70 rounded-2xl">
          <button id="tab-cust-receipt" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition ${currentTab === 'customer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
            📄 Customer Receipt
          </button>
          <button id="tab-kot-receipt" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition ${currentTab === 'kot' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
            👨‍🍳 Kitchen Ticket (KOT)
          </button>
        </div>

        <!-- Printable View -->
        <div class="flex-1 overflow-y-auto py-2" id="printable-receipt-area">
          ${currentTab === 'customer' ? renderReceiptHtml(order) : renderKotHtml(order)}
        </div>

        <!-- Actions -->
        <div class="pt-4 border-t border-slate-200 flex gap-2">
          <button id="print-now-btn" class="flex-1 h-11 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/25">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
            🖨️ Print (80mm)
          </button>
          <button id="download-jpg-btn" class="flex-1 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition shadow-lg">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
            📥 Save as JPG
          </button>
          <button id="done-receipt-btn" class="h-11 px-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition">
            Done
          </button>
        </div>
      </div>
    </div>
  `;

  modalContainer.innerHTML = renderModal();

  const attachListeners = () => {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-receipt-btn')?.addEventListener('click', closeModal);
    document.getElementById('done-receipt-btn')?.addEventListener('click', closeModal);

    document.getElementById('tab-cust-receipt')?.addEventListener('click', () => {
      currentTab = 'customer';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    document.getElementById('tab-kot-receipt')?.addEventListener('click', () => {
      currentTab = 'kot';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    // Print (80mm thermal)
    document.getElementById('print-now-btn')?.addEventListener('click', () => {
      window.print();
    });

    // Download as JPG
    document.getElementById('download-jpg-btn')?.addEventListener('click', async () => {
      const area = document.getElementById('printable-receipt-area');
      if (!area || typeof html2canvas === 'undefined') {
        alert('JPG export not available. Please try again.');
        return;
      }
      const btn = document.getElementById('download-jpg-btn');
      const origText = btn.innerHTML;
      btn.innerHTML = '<span class="animate-pulse">Generating JPG...</span>';
      btn.disabled = true;
      try {
        const canvas = await html2canvas(area.querySelector('.thermal-receipt') || area, {
          scale: 3,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
        });
        const link = document.createElement('a');
        link.download = `BoliFlow_Receipt_${order.id || Date.now()}.jpg`;
        link.href = canvas.toDataURL('image/jpeg', 0.95);
        link.click();
      } catch (err) {
        console.error('[Receipt] JPG export failed:', err);
        alert('Failed to generate JPG. Please try again.');
      } finally {
        btn.innerHTML = origText;
        btn.disabled = false;
      }
    });
  };

  attachListeners();
}
