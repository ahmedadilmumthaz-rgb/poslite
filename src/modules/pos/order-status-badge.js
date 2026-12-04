// BoliFlow Design System — Order Status Badge (POS/KDS)

const statusConfig = {
  NEW: {
    label: 'New',
    bg: 'bg-red-100',
    text: 'text-red-700',
    border: 'border-red-200',
    dot: 'bg-red-500',
    pulse: true
  },
  PREPARING: {
    label: 'Preparing',
    bg: 'bg-amber-100',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    pulse: false
  },
  READY: {
    label: 'Ready',
    bg: 'bg-emerald-100',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
    pulse: false
  },
  COMPLETED: {
    label: 'Completed',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
    pulse: false
  },
  PARTIALLY_REFUNDED: {
    label: 'Partial Refund',
    bg: 'bg-amber-100',
    text: 'text-amber-900',
    border: 'border-amber-300',
    dot: 'bg-amber-500',
    pulse: false
  },
  REFUNDED: {
    label: 'Refunded',
    bg: 'bg-rose-100',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
    pulse: false
  },
  CANCELLED: {
    label: 'Cancelled',
    bg: 'bg-slate-100',
    text: 'text-slate-500',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
    pulse: false
  }
};

/**
 * Renders an order status badge.
 * @param {Object} opts
 * @param {string} opts.status - NEW | PREPARING | READY | COMPLETED
 * @param {boolean} [opts.showDot] - Show colored dot
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliOrderStatusBadge({ status = 'NEW', showDot = true, className = '' }) {
  const config = statusConfig[status] || statusConfig.NEW;

  return `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${config.bg} ${config.text} border ${config.border} ${className}">
      ${showDot ? `<span class="w-1.5 h-1.5 rounded-full ${config.dot} ${config.pulse ? 'animate-pulse' : ''}"></span>` : ''}
      ${config.label}
    </span>
  `;
}

/**
 * Renders an order type badge (Takeout, Dine-In, Delivery).
 */
export function BoliOrderTypeBadge({ orderType = 'TAKEOUT' }) {
  const config = {
    TAKEOUT: { label: '🛍️ Takeout', bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200' },
    DINE_IN: { label: '🍽️ Dine-In', bg: 'bg-purple-100', text: 'text-purple-700', border: 'border-purple-200' },
    DELIVERY: { label: '🛵 Delivery', bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200' }
  }[orderType] || { label: '🛍️ Takeout', bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200' };

  return `
    <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${config.bg} ${config.text} border ${config.border}">
      ${config.label}
    </span>
  `;
}

/**
 * Renders a payment method badge.
 */
export function BoliPaymentBadge({ method = 'cash' }) {
  const m = String(method || '').toLowerCase().replace(/_/g, '');
  const config = {
    cash: { label: '💵 Cash', bg: 'bg-emerald-50', text: 'text-emerald-700' },
    card: { label: '💳 Card', bg: 'bg-indigo-50', text: 'text-indigo-700' },
    qr: { label: '📱 QR', bg: 'bg-pink-50', text: 'text-pink-700' },
    banktransfer: { label: '🏦 Bank Transfer', bg: 'bg-blue-50', text: 'text-blue-700' },
    bank: { label: '🏦 Bank Transfer', bg: 'bg-blue-50', text: 'text-blue-700' },
    account: { label: '🧾 Account (Credit)', bg: 'bg-amber-50', text: 'text-amber-700' },
    customeraccount: { label: '🧾 Account (Credit)', bg: 'bg-amber-50', text: 'text-amber-700' }
  }[m] || { label: '💠 Other', bg: 'bg-slate-100', text: 'text-slate-600' };

  return `
    <span class="inline-block px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide ${config.bg} ${config.text}">
      ${config.label}
    </span>
  `;
}
