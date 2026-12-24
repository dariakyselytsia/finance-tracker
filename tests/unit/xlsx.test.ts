import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../../src/data/csv';
import { columnName, readXlsx, writeXlsx } from '../../src/data/xlsx';
import { crc32, unzip, zip } from '../../src/data/zip';

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789')).toString(16)).toBe('cbf43926');
  });

  it('reads back what it wrote, and deflated entries too', async () => {
    const enc = new TextEncoder();
    const stored = zip([{ name: 'a.txt', data: enc.encode('привіт') }]);
    expect(new TextDecoder().decode((await unzip(stored)).get('a.txt'))).toBe('привіт');

    // A deflated entry, as Excel writes them: swap the stored data for deflated bytes.
    const raw = enc.encode('zażółć '.repeat(50));
    const packed = new Uint8Array(deflateRawSync(raw));
    const z = zip([{ name: 'b.txt', data: packed }]);
    const view = new DataView(z.buffer);
    view.setUint16(8, 8, true); // local header: deflate
    const dir = z.length - 22 - 46 - 5;
    view.setUint16(dir + 10, 8, true); // central header: deflate
    view.setUint32(dir + 24, raw.length, true);
    expect(new TextDecoder().decode((await unzip(z)).get('b.txt'))).toBe('zażółć '.repeat(50));
  });
});

describe('xlsx', () => {
  it('names columns like Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('reads back its own workbook: sheets, text with odd characters, numbers, empty cells', async () => {
    const bytes = writeXlsx([
      {
        name: 'Транзакції',
        columns: [
          { header: 'Дата', width: 12 },
          { header: 'Сума', width: 10, money: true },
          { header: 'Нотатка', width: 30 },
        ],
        rows: [
          ['2026-12-24', 84.5, 'кава & <тістечко> "Żabka"'],
          ['2026-12-23', 12, null],
        ],
      },
      { name: 'Борги', columns: [{ header: 'Сума', width: 10 }], rows: [] },
    ]);
    const sheets = await readXlsx(bytes);
    expect(sheets.map((s) => s.name)).toEqual(['Транзакції', 'Борги']);
    expect(sheets[0].rows).toEqual([
      ['Дата', 'Сума', 'Нотатка'],
      ['2026-12-24', '84.5', 'кава & <тістечко> "Żabka"'],
      ['2026-12-23', '12'],
    ]);
    expect(sheets[1].rows).toEqual([['Сума']]);
  });
});

describe('csv', () => {
  it('writes ";" with a decimal comma and quotes, and reads it back', () => {
    const text = toCsv(['Дата', 'Сума', 'Нотатка'], [['2026-12-24', 84.5, 'кава; "Żabka"\nз собою']]);
    expect(text.startsWith('\uFEFFДата;Сума;Нотатка\r\n2026-12-24;84,5;"кава; ""Żabka""\nз собою"')).toBe(true);
    expect(parseCsv(text)).toEqual([
      ['Дата', 'Сума', 'Нотатка'],
      ['2026-12-24', '84,5', 'кава; "Żabka"\nз собою'],
    ]);
  });

  it('finds a comma or tab separator, and drops empty lines', () => {
    expect(parseCsv('date,amount\n2026-01-02,"1,50"\n\n')).toEqual([
      ['date', 'amount'],
      ['2026-01-02', '1,50'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
