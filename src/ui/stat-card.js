// BoliFlow Design System — Stat Card Component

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
    <div class="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm ${className}">
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs font-bold uppercase text-slate-400 tracking-wider">${label}</div>
          <div class="text-3xl font-extrabold text-slate-900 mt-2">${value}</div>
          ${subtext ? `<div class="text-xs ${trendColor || 'text-slate-400'} font-semibold mt-1">${subtext}</div>` : ''}
        </div>
        ${icon ? `
          <div class="w-12 h-12 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center text-xl">
            ${icon}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

/**
 * Renders a stat card group (multiple stats in a row).
 */
export function BoliStatGroup({ stats = [], className = '' }) {
  const statsHtml = stats.map(stat => BoliStatCard(stat)).join('');
  return `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 ${className}">
      ${statsHtml}
    </div>
  `;
}
