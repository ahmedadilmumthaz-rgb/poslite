// BoliFlow Design System — Payment Method Selector (POS)

/**
 * Renders payment method options.
 * @param {Object} opts
 * @param {string} opts.selectedMethod - Currently selected payment method
 * @param {Array} [opts.methods] - Available methods
 * @returns {string} HTML string
 */
export function BoliPaymentMethodSelector({ selectedMethod = 'cash', methods = null }) {
  const defaultMethods = [
    { id: 'cash', label: 'Cash', icon: '💵', color: 'emerald' },
    { id: 'card', label: 'Card', icon: '💳', color: 'indigo' },
    { id: 'qr', label: 'QR Pay', icon: '📱', color: 'pink' }
  ];

  const paymentMethods = methods || defaultMethods;

  const buttonsHtml = paymentMethods.map(m => {
    const isSelected = selectedMethod === m.id;
    return `
      <button 
        data-payment-method="${m.id}"
        class="h-12 rounded-xl border-2 font-bold text-xs flex items-center justify-center gap-2 transition ${
          isSelected 
            ? 'border-orange-500 bg-orange-50 text-orange-600 shadow-sm' 
            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
        }"
      >
        <span>${m.icon} ${m.label}</span>
      </button>
    `;
  }).join('');

  return `
    <div class="grid grid-cols-${paymentMethods.length} gap-3">
      ${buttonsHtml}
    </div>
  `;
}

/**
 * Renders a compact payment method grid (for sidebar).
 */
export function BoliPaymentMethodGrid({ selectedMethod = 'cash' }) {
  const methods = [
    { id: 'cash', label: 'Cash', icon: '💵' },
    { id: 'card', label: 'Card', icon: '💳' },
    { id: 'qr', label: 'QR Pay', icon: '📱' },
    { id: 'more', label: 'More', icon: '•••' }
  ];

  const buttonsHtml = methods.map(m => {
    const isSelected = selectedMethod === m.id;
    return `
      <button 
        data-payment-method="${m.id}"
        class="payment-method-btn h-12 rounded-xl border flex flex-col items-center justify-center text-[11px] font-bold transition ${
          isSelected 
            ? 'border-orange-500 bg-orange-50/50 text-orange-600 shadow-sm' 
            : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50'
        }"
      >
        <span>${m.icon} ${m.label}</span>
      </button>
    `;
  }).join('');

  return `
    <div class="grid grid-cols-4 gap-2">
      ${buttonsHtml}
    </div>
  `;
}

/**
 * Renders cash tendered input with preset buttons.
 */
export function BoliCashTenderInput({ symbol = '$', total = 0, tendered = 0 }) {
  return `
    <div>
      <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Cash Tendered</label>
      <div class="flex items-center gap-2 mb-3">
        <span class="text-lg font-bold text-slate-400 pl-3">${symbol}</span>
        <input 
          id="cash-tendered-input"
          type="number"
          step="0.01"
          value="${tendered}"
          class="flex-1 h-12 rounded-xl border-2 border-slate-200 px-3 text-lg font-extrabold text-slate-900 focus:border-orange-500 focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-4 gap-2">
        <button data-tender-preset="${total}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">Exact</button>
        <button data-tender-preset="${Math.ceil(total)}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}${Math.ceil(total)}</button>
        <button data-tender-preset="${Math.ceil(total / 10) * 10 || 10}" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}${Math.ceil(total / 10) * 10 || 10}</button>
        <button data-tender-preset="50" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-xs text-slate-700">${symbol}50</button>
      </div>
    </div>
  `;
}
