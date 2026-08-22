// BoliFlow Design System — Payment Method Selector (POS)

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
