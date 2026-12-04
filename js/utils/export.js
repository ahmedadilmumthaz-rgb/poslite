// BoliFlow POS — CSV export helpers

function csvCell(value) {
  const s = value == null ? '' : String(value);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * Downloads an array-of-arrays as a UTF-8 (BOM) CSV file.
 * @param {string} filename e.g. "customer-statement.csv"
 * @param {Array<Array<*>>} rows
 */
export function downloadCSV(filename, rows) {
  const csv = rows.map(r => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Converts an ISO timestamp/date string to YYYY-MM-DD, or '' if invalid.
 */
export function isoDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

/**
 * Checks whether an ISO date falls within an inclusive [start, end] pair.
 * Pass null for an open bound.
 */
export function inDateRange(iso, start, end) {
  const d = isoDate(iso);
  if (!d) return false;
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}