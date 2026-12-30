/** Spreadsheet apps run cells starting with these characters as formulas. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function toCell(value: string | number): string {
  const text =
    typeof value === 'string' && FORMULA_PREFIX.test(value) ? `'${value}` : String(value);

  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((row) => row.map(toCell).join(',')).join('\r\n');
}

export function downloadCsv(fileName: string, csv: string): void {
  // The byte order mark makes Excel read Azerbaijani letters correctly.
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
