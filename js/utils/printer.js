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
        <div class="text-xs text-slate-500 mt-3 italic font-sans">${settings.receiptFooter || 'Thank you for your visit!'}</div>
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
              <h3 class="font-bold text-slate-900">Order Printer Preview</h3>
              <p class="text-xs text-slate-500">Ticket ${order.id}</p>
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
        <div class="pt-4 border-t border-slate-200 flex gap-3">
          <button id="print-now-btn" class="flex-1 h-12 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-semibold flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/25">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
            Print Ticket
          </button>
          <button id="done-receipt-btn" class="h-12 px-6 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition">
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

    document.getElementById('print-now-btn')?.addEventListener('click', () => {
      window.print();
    });
  };

  attachListeners();
}
