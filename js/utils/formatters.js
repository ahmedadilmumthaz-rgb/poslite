// Formatting and helper utilities for BoliPOS Lite

export function formatCurrency(amount, symbol = '$') {
  const num = parseFloat(amount) || 0;
  return `${symbol}${num.toFixed(2)}`;
}

export function formatDate(dateInput, includeTime = true) {
  const date = new Date(dateInput || Date.now());
  const options = {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  };
  if (includeTime) {
    options.hour = '2-digit';
    options.minute = '2-digit';
    options.second = '2-digit';
  }
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

export function generateOrderId() {
  const random = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${Date.now().toString().slice(-4)}${random}`;
}

export function generateZReportId() {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(100 + Math.random() * 900);
  return `Z-${dateStr}-${random}`;
}
