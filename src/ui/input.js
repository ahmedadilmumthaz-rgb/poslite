// BoliFlow Design System — Input Component

import { inputClasses } from '../core/theme.js';

/**
 * Renders a BoliInput.
 * @param {Object} opts
 * @param {string} opts.id - Element ID
 * @param {string} [opts.type] - text | number | email | password | url | date
 * @param {string} [opts.label] - Label text
 * @param {string} [opts.placeholder]
 * @param {string|number} [opts.value]
 * @param {boolean} [opts.required]
 * @param {string} [opts.size] - base | lg
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliInput({ id = '', type = 'text', label = '', placeholder = '', value = '', required = false, size = 'base', className = '' }) {
  const base = size === 'lg' ? inputClasses.lg : inputClasses.base;
  return `
    <div class="${className}">
      ${label ? `<label class="block text-xs font-bold text-slate-700 uppercase mb-1">${label}</label>` : ''}
      <input 
        id="${id}" 
        type="${type}" 
        value="${value}" 
        placeholder="${placeholder}" 
        ${required ? 'required' : ''}
        class="${base}"
      />
    </div>
  `;
}

/**
 * Renders a BoliTextarea.
 */
export function BoliTextarea({ id = '', label = '', placeholder = '', value = '', rows = 3, className = '' }) {
  return `
    <div class="${className}">
      ${label ? `<label class="block text-xs font-bold text-slate-700 uppercase mb-1">${label}</label>` : ''}
      <textarea 
        id="${id}" 
        placeholder="${placeholder}" 
        rows="${rows}"
        class="w-full p-3 rounded-xl border border-slate-200 text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none transition resize-none"
      >${value}</textarea>
    </div>
  `;
}

/**
 * Renders a BoliSelect.
 */
export function BoliSelect({ id = '', label = '', options = [], selectedValue = '', className = '' }) {
  const optionsHtml = options.map(opt => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const txt = typeof opt === 'string' ? opt : opt.label;
    return `<option value="${val}" ${val === selectedValue ? 'selected' : ''}>${txt}</option>`;
  }).join('');

  return `
    <div class="${className}">
      ${label ? `<label class="block text-xs font-bold text-slate-700 uppercase mb-1">${label}</label>` : ''}
      <select id="${id}" class="${inputClasses.base}">
        ${optionsHtml}
      </select>
    </div>
  `;
}
