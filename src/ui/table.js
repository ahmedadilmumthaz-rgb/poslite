// BoliFlow Design System — Table Component

import { tableClasses } from '../core/theme.js';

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
    `<th class="${tableClasses.headerCell} ${col.align === 'right' ? 'text-right' : ''}" ${col.width ? `style="width:${col.width}"` : ''}>${col.label}</th>`
  ).join('');

  const bodyHtml = rows.length > 0 && renderRow
    ? rows.map((row, idx) => renderRow(row, idx)).join('')
    : `<tr><td colspan="${columns.length}" class="${tableClasses.emptyRow}">
        <div class="${tableClasses.emptyIcon}">${emptyIcon}</div>
        ${emptyMessage}
      </td></tr>`;

  return `
    <div id="${id}" class="${tableClasses.shell}">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="${tableClasses.headerRow}">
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
    <td class="${tableClasses.cell} ${cell.align === 'right' ? 'text-right' : ''} ${cell.className || ''}">
      ${cell.html || cell.text || ''}
    </td>
  `).join('');

  return `<tr class="${tableClasses.row} ${className}">${cellsHtml}</tr>`;
}
