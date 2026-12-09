import { describe, expect, it } from 'vitest';
import { CsvWriter } from '@/core/export/CsvWriter';

describe('CsvWriter', () => {
  it('quotes cells containing commas, quotes and new lines', () => {
    const csv = new CsvWriter().write(
      [
        { name: 'Acme, Inc.', note: 'Said "great"\nfollow up' },
        { name: 'Plain', note: undefined },
      ],
      [
        { header: 'Company', value: (row) => row.name },
        { header: 'Note', value: (row) => row.note },
      ],
    );
    expect(csv).toBe('Company,Note\n"Acme, Inc.","Said ""great""\nfollow up"\nPlain,');
  });
});
