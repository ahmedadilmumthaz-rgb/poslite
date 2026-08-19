// BoliFlow Design System — Tabs Component

/**
 * Renders BoliTabs.
 * @param {Object} opts
 * @param {string} opts.id - Container ID
 * @param {Array<{id: string, label: string, icon?: string, count?: number}>} opts.tabs - Tab definitions
 * @param {string} opts.activeTab - Currently active tab ID
 * @param {Function} opts.onTabChange - Callback receiving tab ID
 * @returns {string} HTML string
 */
export function BoliTabs({ id = 'boli-tabs', tabs = [], activeTab = '', onTabChange = null }) {
  const tabsHtml = tabs.map(tab => {
    const isActive = tab.id === activeTab;
    return `
      <button 
        data-tab-id="${tab.id}" 
        class="flex-1 h-11 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 ${
          isActive 
            ? 'bg-slate-900 text-white shadow-sm' 
            : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
        }"
      >
        ${tab.icon ? `<span>${tab.icon}</span>` : ''}
        <span>${tab.label}</span>
        ${tab.count !== undefined ? `<span class="text-[10px] ${isActive ? 'text-orange-300' : 'text-slate-400'}">(${tab.count})</span>` : ''}
      </button>
    `;
  }).join('');

  const container = `
    <div id="${id}" class="flex gap-2 p-1 bg-slate-100 rounded-2xl">
      ${tabsHtml}
    </div>
  `;

  if (onTabChange) {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelectorAll('[data-tab-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          onTabChange(btn.getAttribute('data-tab-id'));
        });
      });
    }, 0);
  }

  return container;
}

/**
 * Renders horizontal category pills (scrollable).
 */
export function BoliCategoryPills({ id = 'category-pills', categories = [], activeId = '', onCategoryChange = null }) {
  const pillsHtml = categories.map(cat => {
    const isActive = cat.id === activeId;
    return `
      <button 
        data-category-pill-id="${cat.id}"
        class="h-11 px-5 rounded-2xl transition flex items-center gap-2.5 shrink-0 text-sm ${
          isActive
            ? 'bg-white border-2 border-orange-500 text-orange-600 font-bold shadow-md shadow-orange-500/10'
            : 'bg-white border border-slate-200 text-slate-700 font-semibold hover:border-slate-300 hover:bg-slate-50'
        }"
      >
        ${cat.icon ? `<span class="text-base flex items-center justify-center">${cat.icon}</span>` : ''}
        <span>${cat.name}</span>
      </button>
    `;
  }).join('');

  const container = `
    <div id="${id}" class="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
      ${pillsHtml}
    </div>
  `;

  if (onCategoryChange) {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelectorAll('[data-category-pill-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          onCategoryChange(btn.getAttribute('data-category-pill-id'));
        });
      });
    }, 0);
  }

  return container;
}
