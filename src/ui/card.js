// BoliFlow Design System — Card Component

import { cardClasses } from '../core/theme.js';

/**
 * Renders a BoliCard.
 * @param {Object} opts
 * @param {string} opts.content - Inner HTML
 * @param {string} [opts.variant] - base | interactive | flat
 * @param {string} [opts.id] - Element ID
 * @param {string} [opts.className] - Additional classes
 * @param {string} [opts.padding] - Padding class (default: p-6)
 * @returns {string} HTML string
 */
export function BoliCard({ content = '', variant = 'base', id = '', className = '', padding = 'p-6' }) {
  const base = cardClasses[variant] || cardClasses.base;
  return `
    <div id="${id}" class="${base} ${padding} ${className}">
      ${content}
    </div>
  `;
}

/**
 * Renders a BoliCard with header and body sections.
 */
export function BoliCardHeader({ title = '', subtitle = '', action = '', id = '' }) {
  return `
    <div id="${id}" class="flex items-center justify-between pb-4 border-b border-slate-100">
      <div>
        <h3 class="text-lg font-bold text-slate-900">${title}</h3>
        ${subtitle ? `<p class="text-xs text-slate-400 mt-0.5">${subtitle}</p>` : ''}
      </div>
      ${action ? `<div>${action}</div>` : ''}
    </div>
  `;
}

/**
 * Renders a BoliCard with a section title.
 */
export function BoliCardSection({ title = '', content = '', className = '' }) {
  return `
    <div class="${className}">
      ${title ? `<h4 class="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">${title}</h4>` : ''}
      ${content}
    </div>
  `;
}
