import { describe, expect, it } from 'vitest';
import type { Category } from '../../src/data/categories';
import { today } from '../../src/data/dates';
import { quickFromModel, rowsFromQuick, type QuickDefaults } from '../../src/data/quickEntry';
import { encodeWav } from '../../src/data/voice';

const cat = (ledger: Category['ledger'], id: string, over: Partial<Category> = {}): Category => ({
  id,
  ledger,
  name: id,
  kind: 'expense',
  archived: false,
  isOther: id.startsWith('other-'),
  order: 1,
  ...over,
});
const categories: Category[] = [
  cat('her', 'cafe'),
  cat('her', 'taxes', { deduction: true }),
  cat('her', 'old', { archived: true }),
  cat('her', 'salary', { kind: 'income' }),
  cat('shared', 'groceries'),
];
const mine: QuickDefaults = { who: 'her', whose: 'mine', currency: 'PLN' };
const one = (item: object, d = mine) => quickFromModel({ heard: 'x', items: [item] }, d, categories).items[0];

describe('quickFromModel', () => {
  it('reads an entry, and fills what was not said from the form', () => {
    expect(one({ kind: 'expense', amount: 12.5, note: ' кава ', categoryId: 'cafe' })).toEqual({
      kind: 'expense',
      amount: 1250,
      currency: 'PLN',
      note: 'кава',
      whose: 'mine',
      categoryId: 'cafe',
      date: today(),
      tag: '',
    });
    expect(one({ kind: 'expense', amount: 5 }, { ...mine, whose: 'half', currency: 'EUR' })).toMatchObject({
      whose: 'half',
      currency: 'EUR',
    });
  });

  it('takes a Category only from the Ledger the entry goes to, and never an archived one', () => {
    expect(one({ amount: 84, whose: 'half', categoryId: 'groceries' }).categoryId).toBe('groceries');
    expect(one({ amount: 84, whose: 'half', categoryId: 'cafe' }).categoryId).toBe('');
    expect(one({ amount: 84, categoryId: 'groceries' }).categoryId).toBe('');
    expect(one({ amount: 84, categoryId: 'old' }).categoryId).toBe('');
  });

  it('keeps income personal, and a Tag only in a Deduction Category', () => {
    expect(one({ kind: 'income', amount: 9000, whose: 'shared', categoryId: 'salary' })).toMatchObject({
      whose: 'mine',
      categoryId: 'salary',
    });
    expect(one({ amount: 1600, categoryId: 'taxes', tag: 'ZUS' }).tag).toBe('ZUS');
    expect(one({ amount: 16, categoryId: 'cafe', tag: 'ZUS' }).tag).toBe('');
  });

  it('leaves a missing or impossible amount empty, and drops an empty entry', () => {
    expect(one({ note: 'кава' }).amount).toBeNull();
    expect(one({ note: 'кава', amount: -3 }).amount).toBeNull();
    expect(one({ note: 'кава', amount: 1e12 }).amount).toBeNull();
    expect(one({ kind: 'expense' })).toBeUndefined();
    expect(quickFromModel(null, mine, categories)).toEqual({ heard: '', items: [] });
  });
});

describe('rowsFromQuick', () => {
  it('makes review rows, with those without an amount named apart', () => {
    const { items } = quickFromModel(
      {
        items: [
          { amount: 84, note: 'Biedronka', whose: 'half', categoryId: 'groceries', date: '2026-12-20' },
          { amount: 5, currency: 'EUR', note: 'кава' },
          { note: 'квіти' },
        ],
      },
      mine,
      categories,
    );
    const { rows, missing } = rowsFromQuick(items, 'her');
    expect(rows).toMatchObject([
      { amount: 8400, ledger: 'shared', split: 'half', categoryId: 'groceries', date: '2026-12-20' },
      { amount: 500, ledger: 'her', split: 'none', categoryId: 'other-expense', foreignCurrency: 'EUR' },
    ]);
    expect(rows[0].foreignCurrency).toBeNull();
    expect(missing).toEqual(['квіти']);
  });
});

describe('encodeWav', () => {
  it('writes a 16-bit mono WAV', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2]), 16000);
    const v = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav.subarray(8, 16))).toBe('WAVEfmt ');
    expect([wav.length, v.getUint32(24, true), v.getUint32(40, true)]).toEqual([52, 16000, 8]);
    expect([0, 1, 2, 3].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
  });
});
