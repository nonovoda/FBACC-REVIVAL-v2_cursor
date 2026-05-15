const escapeCsvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
};

export const rowsToCsv = (rows = [], columns = []) => {
  const header = columns.map((column) => escapeCsvCell(column.label)).join(',');
  const body = rows.map((row) => columns
    .map((column) => escapeCsvCell(column.format ? column.format(row) : row[column.key]))
    .join(','));
  return [header, ...body].join('\n');
};

export const rowsToJson = (rows = []) => JSON.stringify(rows, null, 2);

export const downloadTextFile = ({ filename, content, mimeType = 'text/plain;charset=utf-8' }) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};
