/**
 * Which prices of one day join which of the next, both sorted: one price
 * fans out to all of the other day's; several to several pair up in order,
 * every price joined at least once and no two lines crossing.
 */
export function branches(from: readonly number[], to: readonly number[]): [number, number][] {
  const n = from.length;
  const m = to.length;
  if (n === 0 || m === 0) return [];
  const at = (i: number, len: number, other: number) => (len === 1 ? 0 : Math.round((i * (other - 1)) / (len - 1)));
  const pairs = new Set<string>();
  for (let i = 0; i < n; i++) pairs.add(`${i},${m === 1 ? 0 : at(i, n, m)}`);
  for (let j = 0; j < m; j++) pairs.add(`${n === 1 ? 0 : at(j, m, n)},${j}`);
  return [...pairs].map((p) => p.split(',').map(Number)).map(([i, j]) => [from[i], to[j]]);
}
