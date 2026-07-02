import { OTHER_ID, type CategoryKind } from './categories';
import type { LedgerId } from './types';

export interface SeedCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  isOther: boolean;
  order: number;
}

/** Other always sorts last, whatever the user's own order values grow to. */
const OTHER_ORDER = 1_000_000;

function list(kind: CategoryKind, items: readonly (readonly [id: string, name: string])[]): SeedCategory[] {
  return [
    ...items.map(([id, name], i) => ({ id, name, kind, isOther: false, order: i + 1 })),
    { id: OTHER_ID[kind], name: 'Інше', kind, isOther: true, order: OTHER_ORDER },
  ];
}

const PERSONAL: SeedCategory[] = [
  ...list('expense', [
    ['groceries', 'Продукти'],
    ['eating-out', 'Кафе й ресторани'],
    ['transport', 'Транспорт'],
    ['home', 'Житло'],
    ['health', "Здоров'я"],
    ['beauty', 'Краса й догляд'],
    ['clothes', 'Одяг'],
    ['fun', 'Розваги'],
    ['gifts', 'Подарунки'],
    ['subscriptions', 'Підписки'],
  ]),
  ...list('income', [
    ['salary', 'Зарплата'],
    ['gifts-received', 'Подарунки'],
    ['refunds', 'Повернення'],
  ]),
];

const SHARED: SeedCategory[] = list('expense', [
  ['groceries', 'Продукти'],
  ['eating-out', 'Кафе й ресторани'],
  ['home', 'Житло'],
  ['utilities', 'Комунальні'],
  ['household', 'Побут'],
  ['fun', 'Розваги'],
  ['travel', 'Подорожі'],
]);

/** Default Categories a Ledger starts with; all can be changed except Other. */
export const SEED: Record<LedgerId, readonly SeedCategory[]> = {
  her: PERSONAL,
  his: PERSONAL,
  shared: SHARED,
};
