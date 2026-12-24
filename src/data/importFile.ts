import type { Category } from './categories';
import { parseCsv, toCsv } from './csv';
import { rowsFromBackup, rowsFromOwnTable, type ImportedRows } from './exportData';
import type { Person } from './types';
import { readXlsx } from './xlsx';

/** What a picked file turned out to be: this app's own export or backup, or a table for Gemini to read. */
export type ImportSource = { kind: 'own'; imported: ImportedRows } | { kind: 'table'; csv: string };

/** Accepted: .xlsx, .csv (or .txt) and this app's .json backup. */
export const IMPORT_ACCEPT = '.xlsx,.csv,.txt,.json,text/csv,application/json';

/** Reads a picked file: our own format straight away, anything else as CSV text for Gemini. */
export async function readImportFile(file: File, who: Person, categories: readonly Category[]): Promise<ImportSource> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.json')) {
    const imported = rowsFromBackup(await file.text(), who, categories);
    if (!imported) throw new Error('Це не резервна копія цього застосунку.');
    return { kind: 'own', imported };
  }
  if (name.endsWith('.xlsx')) {
    const sheets = (await readXlsx(new Uint8Array(await file.arrayBuffer()))).filter((s) => s.rows.length > 0);
    if (!sheets.length) throw new Error('У файлі немає даних.');
    const ours = sheets.find((s) => s.name === 'Транзакції') ?? sheets[0];
    const imported = rowsFromOwnTable(ours.rows, who, categories);
    if (imported) return { kind: 'own', imported };
    return { kind: 'table', csv: toCsv(ours.rows[0], ours.rows.slice(1)).replace(/^﻿/, '') };
  }
  if (name.endsWith('.xls')) throw new Error('Старий формат .xls: збережи файл в Excel як .xlsx або .csv.');
  const text = await file.text();
  const imported = rowsFromOwnTable(parseCsv(text), who, categories);
  if (imported) return { kind: 'own', imported };
  return { kind: 'table', csv: text.replace(/^﻿/, '') };
}
