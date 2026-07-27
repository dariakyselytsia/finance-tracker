// Loaded only when someone scans a Receipt, so the AI SDK stays out of the main bundle.
import { getAI, getGenerativeModel, GoogleAIBackend, Schema, type AI, type Part } from 'firebase/ai';
import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { categoriesOf, OTHER_ID, type Category } from './categories';
import type { PreparedImage } from './image';
import { draftFromModel, PACK_UNITS, QTY_UNITS, type ModelReceipt, type ReceiptDraft } from './receipts';
import type { LedgerId } from './types';

/**
 * Stable models with a free tier on the Gemini Developer API (Firebase AI
 * Logic, Spark plan). The second is tried when the first is over its quota or
 * unavailable. See docs/adr/0001-no-backend-firebase-ai-logic.md.
 */
export const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] as const;

let ai: AI | null = null;

/**
 * Firebase AI Logic only answers requests carrying an App Check token, which
 * proves they come from this site. The attestation is Google Cloud Fraud
 * Defense (formerly reCAPTCHA Enterprise): invisible, and free up to 10 000
 * assessments a month without billing. For local testing,
 * VITE_APPCHECK_DEBUG_TOKEN is a debug token registered in the console.
 */
function ensureAppCheck(app: FirebaseApp): void {
  if (ai) return;
  const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  const debugToken = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
  if (!siteKey) throw new Error('Не налаштовано App Check (VITE_RECAPTCHA_SITE_KEY).');
  if (debugToken) (self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
}

function schema(categoryIds: string[]) {
  return Schema.object({
    properties: {
      store: Schema.string({ description: 'Store chain name only, e.g. "Biedronka", "Lidl", "Żabka".' }),
      date: Schema.string({ description: 'Purchase date as YYYY-MM-DD.' }),
      total: Schema.number({
        description: 'The final amount paid in złoty, deposits ("kaucja") included, e.g. 123.45.',
      }),
      lines: Schema.array({
        items: Schema.object({
          properties: {
            rawName: Schema.string({ description: 'Product name exactly as printed.' }),
            nameUk: Schema.string({ description: 'Generic product name in Ukrainian, lowercase, no brand.' }),
            namePl: Schema.string({ description: 'Generic product name in Polish, lowercase, no brand.' }),
            qty: Schema.number({ description: 'Pieces bought, or the weight/volume for weighed goods.' }),
            qtyUnit: Schema.enumString({ enum: [...QTY_UNITS] }),
            packAmount: Schema.number({ description: 'Size of one piece, e.g. 500 for 500 g.' }),
            packUnit: Schema.enumString({ enum: [...PACK_UNITS] }),
            unitPrice: Schema.number({ description: 'Price of one unit (or per kg / l) as printed, before discounts.' }),
            discount: Schema.number({ description: 'Discount on this line in złoty as a positive number, 0 if none.' }),
            total: Schema.number({ description: 'Final line price in złoty after every discount.' }),
            isDeposit: Schema.boolean({ description: 'True for returnable packaging deposits ("kaucja").' }),
            categoryId: Schema.enumString({ enum: categoryIds }),
          },
          optionalProperties: ['packAmount', 'packUnit', 'unitPrice', 'discount'],
        }),
      }),
    },
  });
}

function prompt(categories: Category[]): string {
  const list = categories.map((c) => `- ${c.id}: ${c.name}`).join('\n');
  return `You read a photo of a Polish till receipt and return its contents as JSON.

Rules:
- One line per product. Apply every discount ("Rabat", "Opust", "Upust", loyalty-card prices, "Promocja") to the product it belongs to: put it in "discount" and return the final price in "total"; never return a discount as its own line.
- unitPrice: the printed price of one piece (or per kg / l for weighed goods), before discounts. Read digits carefully: qty × unitPrice − discount must equal total.
- Deposits for returnable packaging ("Kaucja", "Opakowanie zwrotne", "Tara zwrotna", "Tara zastawna", "Butelka zwrotna") are their own lines with isDeposit true; use "${OTHER_ID.expense}" as their categoryId. Every other line has isDeposit false.
- A bag ("Torba", "Reklamówka") is a normal line.
- qty: number of pieces bought (qtyUnit "pcs"), or the weight in kg / volume in l for goods sold by weight (qtyUnit "kg" / "l").
- packAmount / packUnit: the size of ONE piece when the name shows it ("MLEKO 3,2% 1L" → 1 l, "SER 200G" → 200 g, "JAJA 10SZT" → 10 pcs). Omit both when unknown or for goods sold by weight.
- nameUk / namePl: the generic product, without brand, size or percentage: "MLEKO ŁACIATE 3,2% 1L" → "молоко" / "mleko".
- categoryId: the best fitting Category from this list (id: name), or "${OTHER_ID.expense}" if none fits:
${list}
- store: the chain name only, without address or company form.
- date: from the receipt, as YYYY-MM-DD.
- total: the final amount the customer paid, deposits included. Receipts may print a "SUMA PLN" without deposits and then a larger final total with them ("Do zapłaty", "Razem", the card or cash payment): use that final, larger amount. All line totals together must equal it.`;
}

/** Reads a receipt photo into a draft for the person to review. */
export async function scanReceipt(
  app: FirebaseApp,
  image: PreparedImage,
  ledger: LedgerId,
  allCategories: readonly Category[],
): Promise<ReceiptDraft> {
  ensureAppCheck(app);
  ai ??= getAI(app, { backend: new GoogleAIBackend() });
  const categories = categoriesOf(allCategories, ledger, 'expense').filter((c) => !c.archived);
  const ids = categories.map((c) => c.id);
  const parts: Part[] = [
    { type: 'text', text: prompt(categories) },
    { type: 'inlineData', inlineData: { data: image.base64, mimeType: image.mimeType } },
  ];

  let lastError: unknown;
  for (const model of MODELS) {
    try {
      const result = await getGenerativeModel(ai, {
        model,
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema(ids), temperature: 0 },
      }).generateContent(parts);
      return draftFromModel(JSON.parse(result.response.text()) as ModelReceipt, ledger, allCategories);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
