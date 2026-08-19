// BoliFlow Design System — Category Pill (POS)

/**
 * Renders a category pill for the POS.
 * @param {Object} category - Category data
 * @param {boolean} isActive - Whether this category is selected
 * @returns {string} HTML string
 */
export function BoliCategoryPill({ category, isActive = false }) {
  return `
    <button 
      data-category-pill-id="${category.id}"
      class="h-11 px-5 rounded-2xl transition flex items-center gap-2.5 shrink-0 text-sm ${
        isActive
          ? 'bg-white border-2 border-orange-500 text-orange-600 font-bold shadow-md shadow-orange-500/10'
          : 'bg-white border border-slate-200 text-slate-700 font-semibold hover:border-slate-300 hover:bg-slate-50'
      }"
    >
      <span class="text-base flex items-center justify-center">${category.icon || '🏷️'}</span>
      <span>${category.name}</span>
    </button>
  `;
}

/**
 * Renders a horizontal scrollable row of category pills.
 */
export function BoliCategoryPillRow({ categories = [], activeId = '', id = 'category-pills' }) {
  const pillsHtml = categories.map(cat => 
    BoliCategoryPill({ category: cat, isActive: cat.id === activeId })
  ).join('');

  return `
    <div id="${id}" class="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
      ${pillsHtml}
    </div>
  `;
}
