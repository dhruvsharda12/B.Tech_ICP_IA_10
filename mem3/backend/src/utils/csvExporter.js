/**
 * Escapes a single CSV cell per RFC-4180 and neutralizes spreadsheet formula injection.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Converts an array of header names and row arrays into an RFC-4180 CSV string.
 */
export function buildCsv(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

/**
 * Converts an array of { key, label } headers and row objects into an RFC-4180 CSV string.
 */
export function toCsv(headers, rows) {
  const escapeUnquoted = (value) => {
    if (value === null || value === undefined) return '';
    let str = String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = headers.map((h) => escapeUnquoted(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeUnquoted(row[h.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}
