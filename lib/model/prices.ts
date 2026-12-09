// Historical token prices: real Bitcoin (BTC-USD) daily closes in data/token_price_history.json, from the Coinbase
// Exchange public candles endpoint (granularity 86400, UTC day), fetched 2026-12-09, 2019-06-27 to 2026-11-16 (see the
// file's `source` and `fetched` fields). Used for grant prices and vest-date prices. No network calls.
import { TOKEN_SYMBOL } from "../token.ts";
import history from "../../data/token_price_history.json" with { type: "json" };

const ROWS = history.rows as [string, number][];
export const PRICE_ROWS: [string, number][] = ROWS;
const BY_DATE = new Map(ROWS);
export const PRICE_HISTORY = { source: history.source, first: ROWS[0][0], last: ROWS[ROWS.length - 1][0] };

// Daily close for a date, or null outside the saved history.
export function priceOn(date: string): number | null {
  if (date < PRICE_HISTORY.first || date > PRICE_HISTORY.last) return null;
  return BY_DATE.get(date) ?? null;
}

// Close for the date; after the last saved row, the given current quote flagged as estimated.
export function priceOrEstimate(date: string, current: number): { price_usd: number; estimated: boolean } {
  const p = priceOn(date);
  if (p !== null) return { price_usd: p, estimated: false };
  if (date < PRICE_HISTORY.first) throw new Error(`No ${TOKEN_SYMBOL} price before ${PRICE_HISTORY.first} (${date})`);
  return { price_usd: current, estimated: true };
}
export const lastSavedClose = () => ROWS[ROWS.length - 1][1];

// Average Token Price (TTM): mean of the saved daily closes over the 12 months ending on asOf
// (dates after asOf minus one year, through asOf). With no saved closes in that window, the fallback is used.
export function ttmAverage(asOf: string, fallback: number): { price_usd: number; days: number; from: string; to: string } {
  const [y, m, d] = asOf.split("-").map(Number);
  const from = `${y - 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const win = ROWS.filter(([date]) => date > from && date <= asOf);
  if (!win.length) return { price_usd: fallback, days: 0, from, to: asOf };
  const avg = win.reduce((a, [, p]) => a + p, 0) / win.length;
  return { price_usd: Math.round(avg * 10_000) / 10_000, days: win.length, from: win[0][0], to: win.at(-1)![0] };
}

// Calendar-year average of saved daily closes through the requested as-of date (no longer charted; see distributionDateAverage).
export function calendarYearAverage(year: number, asOf: string): number | null {
  const rows = ROWS.filter(([date]) => date.startsWith(`${year}-`) && date <= asOf);
  return rows.length ? rows.reduce((sum, [, price]) => sum + price, 0) / rows.length : null;
}

// Company token distribution calendar: the four calendar quarter-ends, the same for every employee.
const QUARTER_ENDS = ["03-31", "06-30", "09-30", "12-31"];
const quarterEnds = (year: number) => QUARTER_ENDS.map((q) => `${year}-${q}`);
// Latest saved close on or before the date (a missing day uses the prior close); null before the saved history.
export function closeOnOrBefore(date: string): { date: string; close: number } | null {
  let lo = 0, hi = ROWS.length - 1, hit = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (ROWS[mid][0] <= date) { hit = mid; lo = mid + 1; } else hi = mid - 1; }
  return hit < 0 ? null : { date: ROWS[hit][0], close: ROWS[hit][1] };
}
export type DistributionAverage = {
  price_usd: number;
  basis: "year" | "to_date" | "forecast"; // full year, current year so far, or forecast assumption
  dates: { date: string; close_date: string; close: number }[];
};
// Avg Token Price at Distributions for a calendar year: mean close on the company distribution dates
// (Mar 31, Jun 30, Sep 30, Dec 31) on or before asOf. A year after asOf's year is a forecast: the mean of the
// last 4 distribution dates on or before asOf. Dates before the saved history are skipped; null if none remain.
export function distributionDateAverage(year: number, asOf: string): DistributionAverage | null {
  const asOfYear = Number(asOf.slice(0, 4)), forecast = year > asOfYear;
  const wanted = forecast
    ? [...quarterEnds(asOfYear - 1), ...quarterEnds(asOfYear)].filter((d) => d <= asOf).slice(-4)
    : quarterEnds(year).filter((d) => d <= asOf);
  const dates = wanted.flatMap((date) => { const c = closeOnOrBefore(date); return c ? [{ date, close_date: c.date, close: c.close }] : []; });
  if (!dates.length) return null;
  const avg = dates.reduce((s, d) => s + d.close, 0) / dates.length;
  const basis = forecast ? "forecast" : year === asOfYear && wanted.length < 4 ? "to_date" : "year";
  return { price_usd: Math.round(avg * 10_000) / 10_000, basis, dates };
}
