// Loaded only when a month's story is made, so the AI SDK stays out of the main bundle.
import { getAI, getGenerativeModel, GoogleAIBackend, Schema, type AI } from 'firebase/ai';
import type { FirebaseApp } from 'firebase/app';
import { MODELS } from './receiptScan';
import { CARD_KINDS, cleanStory, factsForModel, type Story, type StoryFacts } from './story';

let ai: AI | null = null;

const schema = Schema.object({
  properties: {
    title: Schema.string({ description: 'A short playful name for the month, 2–6 words, lower case.' }),
    summary: Schema.string({ description: 'Two or three sentences about the month as a whole.' }),
    cards: Schema.array({
      items: Schema.object({
        properties: {
          kind: Schema.enumString({ enum: [...CARD_KINDS] }),
          title: Schema.string({ description: 'A few words.' }),
          text: Schema.string({ description: 'One or two sentences.' }),
          refs: Schema.array({ items: Schema.string() }),
        },
      }),
    }),
  },
});

function prompt(f: StoryFacts): string {
  return `Ти пишеш короткі «Підсумки місяця» для застосунку обліку грошей пари. Нижче цифри місяця, які застосунок уже порахував (суми в злотих). Обери з них найцікавіше і напиши українською, тепло й легко, без моралізаторства.

Правила:
- Використовуй лише цифри з даних, нічого не вигадуй і не рахуй нового, крім простих порівнянь («удвічі більше», «на 30% менше»), які видно з даних. Суми пиши як «1 234 zł».
- title: назва місяця на 2–6 слів з маленької літери, за тим, що його вирізняло («місяць кав і подарунків»).
- summary: 2–3 речення про місяць загалом: скільки витрачено проти звичного${f.income !== null ? ', яка частка доходу' : f.paid ? ', хто скільки платив' : ''}.
- cards: від 3 до 5 карток, кожна про одне, у такому порядку, і лише ті, для яких є що сказати:
  - "category": що вирізнялось проти звичного: 1–3 Категорії з найбільшою різницею (refs: їхні ref).
  - "expense": незвична витрата, найбільша чи набагато більша за звичну в її Категорії (refs: ref витрати).
  - "pattern": закономірність: вихідні проти буднів, один тиждень, один магазин (refs: "weekdays", "weeks" або ref магазину).
  - "price": що подорожчало чи подешевшало в Чеках (refs: ref продуктів, до 3).
  - "tip": одна практична порада на наступний місяць з цих цифр (refs: ref Категорії, якої стосується, або порожньо).
- Якщо звичного немає (usualSpent null), не порівнюй зі звичним. Якщо priceChanges порожній, без картки "price".
- refs беруть лише значення поля ref з даних.

Дані:
${factsForModel(f)}`;
}

/** Gemini picks and words the month's findings; the app keeps only what points at its facts. */
export async function writeStory(app: FirebaseApp, facts: StoryFacts): Promise<Story> {
  // Firebase AI Logic only answers requests with an App Check token (see firebase.ts).
  if (!import.meta.env.VITE_RECAPTCHA_SITE_KEY) throw new Error('Не налаштовано App Check (VITE_RECAPTCHA_SITE_KEY).');
  ai ??= getAI(app, { backend: new GoogleAIBackend() });
  let lastError: unknown;
  for (const model of MODELS) {
    try {
      const result = await getGenerativeModel(ai, {
        model,
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.7 },
      }).generateContent(prompt(facts));
      const story = cleanStory(JSON.parse(result.response.text()), facts);
      if (story) return story;
      lastError = new Error('Gemini відповів порожньо.');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
