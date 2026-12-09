import { convert } from "./model/derive.ts";
const SYM: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", CAD: "C$" };
export const money = (amount: number, ccy: string) =>
  `${amount < 0 ? "−" : ""}${SYM[ccy] ?? ccy + " "}${Math.abs(Math.round(amount)).toLocaleString("en-US")}`;
export const signedMoney = (amount: number, ccy: string) => `${amount >= 0 ? "+" : "−"}${money(Math.abs(amount), ccy)}`;
// Token amounts are fractional (BTC). Under 1: always 4 decimals (0.0412). From 1 up: up to 4 decimals, trailing zeros
// trimmed (3.12, 1,234.5). Thousands separators. A non-zero amount that would round to 0 shows "<0.0001", never 0.
const UNIT_MAX_DP = 4, UNIT_MIN = 10 ** -UNIT_MAX_DP;
const fixed = (n: number, min: number, max: number) => n.toLocaleString("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });
export const units = (n: number) => {
  const a = Math.abs(n), sign = n < 0 ? "-" : "";
  if (a === 0) return "0";
  if (a < UNIT_MIN / 2) return `${sign}<${fixed(UNIT_MIN, UNIT_MAX_DP, UNIT_MAX_DP)}`;
  const r = Math.round(a * 10 ** UNIT_MAX_DP) / 10 ** UNIT_MAX_DP;
  return sign + (r < 1 ? fixed(r, UNIT_MAX_DP, UNIT_MAX_DP) : fixed(r, 0, UNIT_MAX_DP));
};
export const signedUnits = (n: number) => `${n >= 0 ? "+" : "−"}${units(Math.abs(n))}`;
// Short token label for tight spots (bar tops): from 1,000 "1.2k"; from 1 up to 2 decimals (2.46); under 1 as units().
export const compactUnits = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1000) return `${fixed(n / 1000, 0, 1)}k`;
  if (a >= 1) return fixed(n, 0, 2);
  return units(n);
};
// Axis tick label: trimmed decimals (0, 0.5, 1, 1.5; 0.002), "k" from 1,000. Ticks are nice multiples of a 1/2/5 step,
// so distinct ticks keep distinct labels down to a 0.0001 step.
export const axisUnits = (v: number) => {
  const r = Math.round(v * 10 ** UNIT_MAX_DP) / 10 ** UNIT_MAX_DP;
  return Math.abs(r) >= 1000 ? `${fixed(r / 1000, 0, 3)}k` : fixed(r, 0, UNIT_MAX_DP);
};
export const pct = (x: number) => `${x >= 0 ? "+" : "−"}${(Math.abs(x) * 100).toFixed(1)}%`;
export const price = (p: number) => `$${fixed(p, 2, 2)}`; // $64,816.79
// Pay-currency amount shown in the chosen display currency.
export const show = (amount: number, pay: string, display: string) => money(convert(amount, pay, display), display);
export const showUsd = (usd: number, display: string) => money(convert(usd, "USD", display), display);
// The only four grant types shown anywhere (VestBands, GrantsTable, guide, timeline).
export const GRANT_LABEL: Record<string, string> = { new_hire: "Hire Grant", promotion: "Promotion Grant", bonus: "Bonus Grant", refresh: "Refresher Grant" };
// Short grant-type words for legends and markers (same words as the Fiat events: Hire, Promotion).
export const GRANT_SHORT: Record<string, string> = { new_hire: "Hire", promotion: "Promotion", bonus: "Bonus", refresh: "Refresher" };
// "2026" for the current year, "2027 Forecast" for the forecast year.
export const yearLabel = (y: { year: number; forecast: boolean }) => (y.forecast ? `${y.year} Forecast` : `${y.year}`);
// Performance Rating card score, e.g. "4 / 5".
export const ratingScore = (score: number) => `${score} / 5`;
