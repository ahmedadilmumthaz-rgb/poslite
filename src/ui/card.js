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
