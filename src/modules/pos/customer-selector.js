// BoliFlow Design System — Customer Selector (POS)

/**
 * Renders a customer selector dropdown.
 * @param {Object} opts
 * @param {string} opts.id - Element ID
 * @param {Array} opts.customers - Customer list
 * @param {string} opts.selectedId - Currently selected customer ID
 * @returns {string} HTML string
 */
export function BoliCustomerSelector({ id = 'cart-customer-select', customers = [], selectedId = '' }) {
  const optionsHtml = customers.map(c => `
    <option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>
      ${c.name}
    </option>
  `).join('');

  return `
    <div class="flex items-center gap-2">
      <div class="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center shrink-0 text-sm">
        👤
      </div>
      <select id="${id}" class="flex-1 h-10 rounded-xl bg-white border border-slate-200 px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-orange-500 shadow-sm">
        ${optionsHtml}
      </select>
    </div>
  `;
}

/**
 * Renders a phone number input for takeaway/delivery orders.
 */
export function BoliCustomerPhone({ id = 'cart-phone-input', value = '' }) {
  return `
    <div class="flex items-center gap-2">
      <span class="text-xs text-slate-400 shrink-0">📞 Contact:</span>
      <input 
        id="${id}" 
        type="text" 
        value="${value}"
        placeholder="Phone number for pickup SMS..."
        class="flex-1 h-9 rounded-xl border border-slate-200 px-2.5 text-xs text-slate-800 focus:outline-none focus:border-orange-500"
      />
    </div>
  `;
}
