// BoliFlow Design System — Badge Component

import { badgeClasses, countBadgeClasses } from '../core/theme.js';

/**
 * Renders a BoliBadge.
 * @param {Object} opts
 * @param {string} opts.label - Badge text
 * @param {string} [opts.variant] - primary | success | warning | danger | neutral | dark
 * @param {string} [opts.icon] - Emoji or SVG prefix
 * @param {boolean} [opts.pulse] - Animate pulse
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliBadge({ label = '', variant = 'neutral', icon = '', pulse = false, className = '' }) {
  const base = badgeClasses[variant] || badgeClasses.neutral;
  const pulseClass = pulse ? 'animate-pulse' : '';
  return `
    <span class="inline-flex items-center gap-1 ${base} ${pulseClass} ${className}">
      ${icon ? `<span>${icon}</span>` : ''}
      ${label}
    </span>
  `;
}

/**
 * Renders a pill badge with count.
 */
export function BoliCountBadge({ count = 0, variant = 'primary', className = '' }) {
  const base = countBadgeClasses[variant] || countBadgeClasses.neutral;

  return `
    <span class="${base} ${className}">
      ${count}
    </span>
  `;
}
