// BoliFlow Design System — Empty State Component

/**
 * Renders a BoliEmptyState.
 * @param {Object} opts
 * @param {string} opts.icon - Emoji or icon
 * @param {string} opts.title - Main heading
 * @param {string} opts.description - Subtext
 * @param {string} [opts.action] - HTML for action button
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliEmptyState({ icon = '📭', title = 'Nothing here yet', description = '', action = '', className = '' }) {
  return `
    <div class="py-16 text-center ${className}">
      <div class="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto text-2xl mb-3">
        ${icon}
      </div>
      <h3 class="font-bold text-slate-800 text-lg">${title}</h3>
      ${description ? `<p class="text-slate-400 text-sm mt-1 max-w-xs mx-auto">${description}</p>` : ''}
      ${action ? `<div class="mt-4">${action}</div>` : ''}
    </div>
  `;
}

/**
 * Renders a dashed border empty state (for containers).
 */
export function BoliDashedEmpty({ icon = '🛒', title = 'Empty', description = '', className = '' }) {
  return `
    <div class="h-56 flex flex-col items-center justify-center text-center p-6 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200 my-auto ${className}">
      <div class="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center text-xl mb-2">
        ${icon}
      </div>
      <p class="font-bold text-slate-700 text-xs">${title}</p>
      ${description ? `<p class="text-[11px] text-slate-400 mt-1">${description}</p>` : ''}
    </div>
  `;
}
