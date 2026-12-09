import { displayYears } from "./model/config.ts";
export type SP = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
// Year from the query string if it is one of the displayed years (current Y, Y+1 forecast), else the current year.
export function pickYear(v: string | string[] | undefined, asOf: string): number {
  const y = Number(one(v)), years = displayYears(asOf);
  return years.includes(y) ? y : years[0];
}
// Query string to carry across tabs (currency + presenter step).
export function carry(sp: Record<string, string | string[] | undefined>, keys = ["ccy", "tour"]) {
  const q = new URLSearchParams();
  for (const k of keys) { const v = one(sp[k]); if (v) q.set(k, v); }
  return q.size ? `?${q}` : "";
}
