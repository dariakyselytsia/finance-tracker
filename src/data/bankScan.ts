// Loaded only when someone imports from the bank, so the AI SDK stays out of the main bundle.
import { getAI, getGenerativeModel, GoogleAIBackend, Schema, type AI, type Part } from 'firebase/ai';
import type { FirebaseApp } from 'firebase/app';
import { rowsFromModel, type BankRow } from './bank';
import { categoriesOf, OTHER_ID, type Category } from './categories';
import { today } from './dates';
import { MODELS } from './receiptScan';
import type { LedgerId } from './types';

/** A screenshot or a PDF ready to send to the model. */
export interface BankFile {
  base64: string;
  mimeType: 'image/jpeg' | 'application/pdf';
  name: string;
}

let ai: AI | null = null;

function schema(categoryIds: string[]) {
  return Schema.object({
    properties: {
      payments: Schema.array({
        items: Schema.object({
          properties: {
            date: Schema.string({ description: 'Date of the payment as YYYY-MM-DD.' }),
            amount: Schema.number({ description: 'Amount taken from the account, as a positive number, e.g. 45.99.' }),
            currency: Schema.string({ description: 'Currency of that amount, e.g. "PLN", "EUR".' }),
            merchant: Schema.string({
              description:
                'Who was paid, short and clean: "Biedronka", "Uber", "Allegro", or the recipient of a transfer.',
            }),
            outgoing: Schema.boolean({ description: 'True for money going out, false for money coming in.' }),
            categoryId: Schema.enumString({ enum: categoryIds }),
          },
        }),
      }),
    },
  });
}

function prompt(categories: Category[]): string {
  const list = categories.map((c) => `- ${c.id}: ${c.name}`).join('\n');
  return `You read screenshots or PDF statements from a Polish banking app (mBank, PKO BP, ING, Santander, Pekao, Millennium, Revolut or another) and return the payments in them as JSON.

Rules:
- One item per payment: card payments, BLIK, transfers out, direct debits, standing orders, bank fees. Use what each row shows; never add up or split rows.
- Money coming in (salary, transfers received, refunds, "zwrot", cashback) gets outgoing false. Skip rejected or cancelled payments ("odrzucona", "anulowana"). Keep pending ones ("oczekująca", "blokada").
- amount: the amount taken from the account, without a minus sign. When a payment shows both a foreign amount and the amount charged in złoty, use the złoty amount and currency "PLN".
- date: the day of the payment as YYYY-MM-DD. Today is ${today()}; when a row shows no year, it is the latest such date not after today. When rows sit under a day heading ("Dzisiaj", "Wczoraj", "12 marca"), use that day.
- merchant: the shop or service, without card numbers, city, "Płatność kartą", "Zakup BLIK" or reference numbers: "BIEDRONKA 1234 WARSZAWA" → "Biedronka", "UBER *TRIP HELP.UBER.COM" → "Uber". For a transfer, the recipient and, if short, its title.
- categoryId: the best fitting Category from this list (id: name), or "${OTHER_ID.expense}" if none fits:
${list}
- The same payment can show on two overlapping screenshots: return it once.
- If there are no payments, return an empty list.`;
}

/** Reads banking screenshots or statements into rows for the person to review. */
export async function scanBank(
  app: FirebaseApp,
  files: readonly BankFile[],
  ledger: LedgerId,
  allCategories: readonly Category[],
): Promise<BankRow[]> {
  // Firebase AI Logic only answers requests with an App Check token (see firebase.ts).
  if (!import.meta.env.VITE_RECAPTCHA_SITE_KEY) throw new Error('Не налаштовано App Check (VITE_RECAPTCHA_SITE_KEY).');
  ai ??= getAI(app, { backend: new GoogleAIBackend() });
  const categories = categoriesOf(allCategories, ledger, 'expense').filter((c) => !c.archived);
  const parts: Part[] = [
    { type: 'text', text: prompt(categories) },
    ...files.map((f): Part => ({ type: 'inlineData', inlineData: { data: f.base64, mimeType: f.mimeType } })),
  ];

  let lastError: unknown;
  for (const model of MODELS) {
    try {
      const result = await getGenerativeModel(ai, {
        model,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema(categories.map((c) => c.id)),
          temperature: 0,
        },
      }).generateContent(parts);
      const answer = JSON.parse(result.response.text()) as { payments?: unknown };
      return rowsFromModel(answer.payments, ledger, allCategories);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
