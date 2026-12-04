// BoliFlow Design System — Stat Card Component

import { statClasses } from '../core/theme.js';

/**
 * Renders a BoliStatCard.
 * @param {Object} opts
 * @param {string} opts.label - Metric label
 * @param {string|number} opts.value - Metric value
 * @param {string} [opts.subtext] - Subtitle text
 * @param {string} [opts.icon] - Emoji or icon
 * @param {string} [opts.trend] - up | down | neutral
 * @param {string} [opts.trendColor] - Color class for trend
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliStatCard({ label = '', value = '', subtext = '', icon = '', trend = '', trendColor = '', className = '' }) {
  return `
    <div class="${statClasses.card} ${className}">
      <div class="flex items-center justify-between gap-3">
        <div class="${statClasses.content}">
          <div class="${statClasses.label}">${label}</div>
          <div class="${statClasses.value}">${value}</div>
          ${subtext ? `<div class="${statClasses.subtext} ${trendColor || 'text-slate-400'}">${subtext}</div>` : ''}
        </div>
        ${icon ? `
          <div class="${statClasses.icon}">
            ${icon}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

/**
 * Renders a stat card group (multiple stats in a row).
 * @param {Object} opts
 * @param {Array<Object>} [opts.stats] - Stat card configs passed to BoliStatCard
 * @param {string} [opts.cols] - '1' | '2' | '3' | '4' column layout (default: 4 on desktop)
 * @param {string} [opts.className] - Additional grid classes
 * @returns {string} HTML string
 */
export function BoliStatGroup({ stats = [], cols = '4', className = '' }) {
  const gridCols = {
    '1': 'grid-cols-1',
    '2': 'grid-cols-1 sm:grid-cols-2',
    '3': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    '4': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  }[cols] || 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  const statsHtml = stats.map(stat => BoliStatCard(stat)).join('');
  return `
    <div class="grid ${gridCols} gap-4 sm:gap-5 ${className}">
      ${statsHtml}
    </div>
  `;
}
