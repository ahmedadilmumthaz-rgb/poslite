// BoliFlow Design System — Payment Method Selector (POS)

const ALL_METHODS = [
  { id: 'cash', label: 'Cash', icon: '💵' },
  { id: 'card', label: 'Card', icon: '💳' },
  { id: 'qr', label: 'QR Pay', icon: '📱' },
  { id: 'bankTransfer', label: 'Bank Transfer', icon: '🏦' },
  { id: 'account', label: 'Customer Acct', icon: '🧾' },
  { id: 'giftCard', label: 'Gift Card', icon: '🎁' },
];

/**
 * Renders a compact payment method grid (for sidebar / checkout).
 * @param {Object} opts
 * @param {string} [opts.selectedMethod] - 'cash' | 'card' | 'qr' | 'bankTransfer' | 'account' | 'giftCard'
 * @param {Record<string, boolean>} [opts.enabled] - Enabled map (defaults all true)
 * @param {Array<string>} [opts.exclude] - Method ids to skip regardless (e.g. account needs a customer)
 */
export function BoliPaymentMethodGrid({ selectedMethod = 'cash', enabled = null, exclude = [] }) {
  const enabledMap = { cash: true, card: true, qr: true, bankTransfer: true, account: true, giftCard: true, ...(enabled || {}) };

  const methods = ALL_METHODS
    .filter(m => enabledMap[m.id] !== false && !exclude.includes(m.id))
    .map(m => m)
    .concat(); // 5 methods -> two rows (4 + 1, or dynamic)

  const buttonsHtml = methods.map(m => {
    const isSelected = selectedMethod === m.id;
    return `
      <button 
        data-payment-method="${m.id}"
        aria-label="${m.label}"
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
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2">
      ${buttonsHtml}
    </div>
  `;
}