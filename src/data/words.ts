/** "1 покупка", "3 покупки", "12 покупок". */
export function plural(n: number, one: string, few: string, many: string): string {
  const last = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${!teen && last === 1 ? one : !teen && last >= 2 && last <= 4 ? few : many}`;
}
