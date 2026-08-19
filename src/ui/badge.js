// BoliFlow Design System — Badge Component

import { badgeClasses } from '../core/theme.js';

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
 * Renders a status dot badge (small colored dot + text).
 */
export function BoliStatusDot({ label = '', color = 'bg-slate-400', className = '' }) {
  return `
    <span class="inline-flex items-center gap-1.5 text-xs font-semibold ${className}">
      <span class="w-2 h-2 rounded-full ${color}"></span>
      ${label}
    </span>
  `;
}

/**
 * Renders a pill badge with count.
 */
export function BoliCountBadge({ count = 0, variant = 'primary', className = '' }) {
  const bg = {
    primary: 'bg-orange-500 text-white',
    success: 'bg-emerald-500 text-white',
    warning: 'bg-amber-500 text-white',
    danger: 'bg-red-500 text-white',
    neutral: 'bg-slate-200 text-slate-700'
  }[variant] || 'bg-slate-200 text-slate-700';

  return `
    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${bg} ${className}">
      ${count}
    </span>
  `;
}
