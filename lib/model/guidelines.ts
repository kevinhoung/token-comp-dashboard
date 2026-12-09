// Grant guideline calibrations: when the token grant table (config.ts tokenGuidelineTable) was re-derived, at what reference
// price, and which table is in force on a date. Computed from the saved daily closes; no network calls.
import {
  FIRST_CALIBRATION_DATE, LEVELS, TOKEN_GUIDELINE_TYPES, RATINGS, RECALIBRATION_THRESHOLD, REFERENCE_WINDOW_MONTHS,
  cycleDates, floorUnits, levelNum, tokenGuidelineTable, type TokenGuidelineTable, type TokenGuidelineType, type RatingCode,
} from "./config.ts";
import { addMonths } from "./dates.ts";
import { PRICE_ROWS } from "./prices.ts";
import type { TokenGuideline } from "./types.ts";
import { TOKEN_SYMBOL } from "../token.ts";

type Rows = [string, number][];

// Reference price for a cycle: mean daily close over the REFERENCE_WINDOW_MONTHS before it (cycle - 6 months to the day before).
export function referencePrice(cycle: string, rows: Rows = PRICE_ROWS) {
  const from = addMonths(cycle, -REFERENCE_WINDOW_MONTHS);
  const win = rows.filter(([d]) => d >= from && d < cycle);
  if (!win.length) throw new Error(`No ${TOKEN_SYMBOL} closes in the ${REFERENCE_WINDOW_MONTHS} months before ${cycle}`);
  const avg = win.reduce((a, [, p]) => a + p, 0) / win.length;
  return { price_usd: Math.round(avg * 10_000) / 10_000, from: win[0][0], to: win.at(-1)![0], days: win.length };
}

// One check per cycle from the first calibration through asOf: the reference price, the change vs the price used at the
// last calibration, and whether the 50% rule fired (the first cycle is the initial calibration).
export interface CalibrationCheck {
  cycle: string; reference_price_usd: number; last_reference_usd: number | null; change: number | null; recalibrated: boolean;
  window: { from: string; to: string; days: number };
}
export function calibrationChecks(asOf: string, rows: Rows = PRICE_ROWS): CalibrationCheck[] {
  const out: CalibrationCheck[] = [];
  let last: number | null = null;
  for (const c of cycleDates(FIRST_CALIBRATION_DATE, asOf)) {
    const r = referencePrice(c, rows);
    const change = last === null ? null : r.price_usd / last - 1;
    const recalibrated = change === null || Math.abs(change) > RECALIBRATION_THRESHOLD;
    out.push({ cycle: c, reference_price_usd: r.price_usd, last_reference_usd: last, change, recalibrated,
      window: { from: r.from, to: r.to, days: r.days } });
    if (recalibrated) last = r.price_usd;
  }
  return out;
}

// The stored table rows (dim_token_guideline): one row per calibration, level and grant type, as known on asOf.
export function tokenGuidelines(asOf: string, rows: Rows = PRICE_ROWS): TokenGuideline[] {
  const out: TokenGuideline[] = [];
  for (const c of calibrationChecks(asOf, rows)) if (c.recalibrated) {
    const table = tokenGuidelineTable(c.reference_price_usd);
    for (const level of LEVELS) for (const grant_type of TOKEN_GUIDELINE_TYPES)
      out.push({ effective_date: c.cycle, reference_price_usd: c.reference_price_usd, reference_from: c.window.from,
        reference_to: c.window.to, level, grant_type, units: table[level][grant_type], is_sample: true });
  }
  return out;
}

// Calibration effective dates with their reference prices, oldest first.
export function calibrations(g: TokenGuideline[]): { effective_date: string; reference_price_usd: number }[] {
  const m = new Map<string, number>();
  for (const r of g) m.set(r.effective_date, r.reference_price_usd);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([effective_date, reference_price_usd]) => ({ effective_date, reference_price_usd }));
}

// The table in force on a date: the latest calibration effective on or before it.
export function tableOn(g: TokenGuideline[], date: string): { effective_date: string; table: TokenGuidelineTable } {
  const eff = calibrations(g).filter((c) => c.effective_date <= date).at(-1)?.effective_date;
  if (!eff) throw new Error(`No ${TOKEN_SYMBOL} guideline in force on ${date}`);
  const table: TokenGuidelineTable = {};
  for (const r of g) if (r.effective_date === eff) {
    table[r.level] ??= { new_hire: 0, refresh: 0, promotion: 0, bonus: 0 };
    table[r.level][r.grant_type] = r.units;
  }
  return { effective_date: eff, table };
}

// Units for a grant from a table: Hire, Refresher and Bonus by the level, Bonus times the rating multiplier; Promotion =
// the new level's Promotion units (the smallest Promotion grant into that level; the grant itself is the replaced
// Refresher x PROMOTION_UPLIFT, see config.ts promotionUnits).
export function guidelineUnits(table: TokenGuidelineTable, type: TokenGuidelineType, level: string,
  opts: { rating?: RatingCode; fromLevel?: string } = {}): number {
  if (!table[level]) throw new Error(`Unknown level ${level} (use L1 to L8)`);
  if (type === "bonus") return floorUnits(table[level].bonus * RATINGS[opts.rating ?? "ME"].multiplier);
  if (type === "promotion" && (!opts.fromLevel || levelNum(opts.fromLevel) >= levelNum(level)))
    throw new Error("promotion needs a lower fromLevel");
  return table[level][type];
}
