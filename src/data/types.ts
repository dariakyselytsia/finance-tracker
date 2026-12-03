/** One of the two people using the app. */
export type Person = 'her' | 'his';
export const PEOPLE: readonly Person[] = ['her', 'his'];

export type LedgerId = Person | 'shared';

export function isPerson(v: unknown): v is Person {
  return v === 'her' || v === 'his';
}
