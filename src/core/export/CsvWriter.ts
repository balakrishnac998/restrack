const NEEDS_QUOTING = /[",\n\r]/;

const escapeCell = (value: unknown): string => {
  const text = value === undefined || value === null ? '' : String(value);
  return NEEDS_QUOTING.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export interface CsvColumn<T> {
  readonly header: string;
  readonly value: (row: T) => unknown;
}

export class CsvWriter {
  write<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
    const header = columns.map((column) => escapeCell(column.header)).join(',');
    const body = rows.map((row) => columns.map((column) => escapeCell(column.value(row))).join(','));
    return [header, ...body].join('\n');
  }
}
