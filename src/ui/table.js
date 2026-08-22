// BoliFlow Design System — Table Component

/**
 * Renders a BoliTable.
 * @param {Object} opts
 * @param {string} opts.id - Table container ID
 * @param {Array<{key: string, label: string, align?: string, width?: string}>} opts.columns - Column definitions
 * @param {Array<Object>} opts.rows - Row data
 * @param {Function} opts.renderRow - Function receiving (row, index) returning HTML for <tr>
 * @param {string} [opts.emptyMessage] - Message when no rows
 * @param {string} [opts.emptyIcon] - Emoji for empty state
 * @returns {string} HTML string
 */
export function BoliTable({ id = 'boli-table', columns = [], rows = [], renderRow = null, emptyMessage = 'No data found', emptyIcon = '📭' }) {
  const headerCells = columns.map(col => 
    `<th class="px-6 py-4 ${col.align === 'right' ? 'text-right' : ''}" ${col.width ? `style="width:${col.width}"` : ''}>${col.label}</th>`
  ).join('');

  const bodyHtml = rows.length > 0 && renderRow
    ? rows.map((row, idx) => renderRow(row, idx)).join('')
    : `<tr><td colspan="${columns.length}" class="py-12 text-center text-slate-400 text-sm">
        <div class="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto text-2xl mb-3">${emptyIcon}</div>
        ${emptyMessage}
      </td></tr>`;

  return `
    <div id="${id}" class="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="bg-slate-50 border-b border-slate-100 text-slate-400 uppercase text-[11px] font-bold tracking-wider">
            ${headerCells}
          </tr>
        </thead>
        <tbody>
          ${bodyHtml}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Renders a single table row.
 */
export function BoliTableRow({ cells = [], className = '' }) {
  const cellsHtml = cells.map(cell => `
    <td class="px-6 py-4 ${cell.align === 'right' ? 'text-right' : ''} ${cell.className || ''}">
      ${cell.html || cell.text || ''}
    </td>
  `).join('');

  return `<tr class="hover:bg-slate-50/80 transition border-b border-slate-100 ${className}">${cellsHtml}</tr>`;
}
