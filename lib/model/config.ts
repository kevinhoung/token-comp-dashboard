// Comp rules for the fictional sample. Change these constants to change the model.
// Grants are a fixed number of tokens set by level, type and rating (grant guideline table below), not USD converted at the
// grant-date price. Salaries are in the employee's pay currency.
// "Today" is not a constant: pass asOf (todayPT() in lib/model/dates.ts) everywhere.
import { addMonths, daysInMonth, parts, yearOf, ymd } from "./dates.ts";

// Token amounts are fractional (the sample token is BTC). TOKEN_UNIT is the smallest step a grant, tranche or bonus is
// rounded to (0.0001 token). The rounding rules below are the whole-token rules of a ~$10 token scaled by TOKEN_UNIT:
// "nearest 100 / 50 units" = nearest 0.01 / 0.005 token, "up to 10 units" = up to 0.001 token, "down to a whole unit"
// = down to 0.0001 token. Every stored amount and every sum is snapped to UNIT_DECIMALS so no float dust is kept.
export const UNIT_DECIMALS = 4;
export const TOKEN_UNIT = 10 ** -UNIT_DECIMALS;
const SCALE = 10 ** UNIT_DECIMALS;
export const fixUnits = (x: number) => Math.round(x * SCALE) / SCALE || 0;
export const sumUnits = (xs: number[]) => fixUnits(xs.reduce((a, b) => a + b, 0));
// Round to a multiple of `steps` TOKEN_UNITs (the epsilon absorbs float error, as the old `+ 1e-9` did).
export const floorUnits = (x: number, steps = 1) => (Math.floor((x * SCALE) / steps + 1e-6) * steps) / SCALE;
export const ceilUnits = (x: number, steps = 1) => (Math.ceil((x * SCALE) / steps - 1e-6) * steps) / SCALE;
export const roundToUnits = (x: number, steps = 1) => (Math.round((x * SCALE) / steps) * steps) / SCALE;

// Company comp calendar: review cycles take effect May 1 and Nov 1. Everyone is reviewed at both cycles once eligible:
// a rating and a Bonus every cycle. Refreshers are annual; a Promotion grant on the promotion date replaces the next
// Refresher and restarts the annual cycle (see annualGrantCycle). Merit raises are once a year per person (never within 6 months after a
// promotion); promotions and downlevels also take effect on a cycle date.
export const CYCLE_EFFECTIVE_MONTH_DAYS = ["05-01", "11-01"] as const;
export const cycleDatesIn = (y: number) => CYCLE_EFFECTIVE_MONTH_DAYS.map((md) => `${y}-${md}`);
export function cycleDates(from: string, to: string): string[] {
  const out: string[] = [];
  for (let y = yearOf(from); y <= yearOf(to); y++) for (const d of cycleDatesIn(y)) if (d >= from && d <= to) out.push(d);
  return out;
}
// Latest cycle date on or before asOf, and the first one after it.
export const latestCycle = (asOf: string) => cycleDates(ymd(yearOf(asOf) - 1, 1, 1), asOf).at(-1)!;
export const nextCycle = (asOf: string) => cycleDates(asOf, ymd(yearOf(asOf) + 1, 12, 31)).find((d) => d > asOf)!;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const cycleLabel = (eff: string) => `${yearOf(eff)}-${MON[parts(eff)[1] - 1]}`; // "2026-Nov"
export const reviewLabel = (eff: string) => `${MON[parts(eff)[1] - 1]} ${yearOf(eff)} Review`; // "Nov 2026 Review"

// New-hire token grant: once, at hire. Vests yearly on the hire-date anniversary.
export const NEW_HIRE_VESTING = [0.3, 0.4, 0.2, 0.1] as const;

// Bonus grants vest 100% 6 months after the grant date; Refresher and Promotion grants vest 100% after 12 months.
// Bonus can be granted at every cycle (a spot award); Refresher and Promotion are annual (see annualGrantCycle).
export const CYCLE_GRANT_VEST_MONTHS = { bonus: 6, refresh: 12, promotion: 12 } as const;
export type CycleGrantType = keyof typeof CYCLE_GRANT_VEST_MONTHS;
export const vestMonths = (type: CycleGrantType) => CYCLE_GRANT_VEST_MONTHS[type];

// Promotions (uplevels) are at least this many months apart; buildPersona throws otherwise.
export const MIN_MONTHS_BETWEEN_PROMOTIONS = 12;
// Merit raises: at most one per 12 months, and none within this many months after a promotion (buildPersona throws).
export const MIN_MONTHS_BETWEEN_MERITS = 12;
export const MIN_MONTHS_PROMOTION_TO_MERIT = 6;

// Distribution: quarterly batches on calendar quarter-ends (Mar 31, Jun 30, Sep 30, Dec 31).
// A vested tranche is distributed on the first quarter-end on or after (vest date + 1 calendar month).
// All of one employee's tranches with the same distribution date form one batch.
// Examples: vest Nov 1 -> Dec 31; vest May 1 -> Jun 30; vest Oct 1 -> Dec 31; vest Dec 15 -> Mar 31 next year.
// A batch dated on or before today counts as distributed; later batches are scheduled.
export const DISTRIBUTION_RULE = { kind: "quarterly", quarterEndMonths: [3, 6, 9, 12], lagMonths: 1 } as const;
export function distributionDate(vestDate: string): string {
  const [y, m] = parts(addMonths(vestDate, DISTRIBUTION_RULE.lagMonths));
  const qm = DISTRIBUTION_RULE.quarterEndMonths.find((q) => q >= m)!; // end of the quarter holding vest + 1 month
  return ymd(y, qm, daysInMonth(y, qm));
}

// Performance ratings, one per cycle (May 1 and Nov 1) once bonus-eligible. The rating sets the bonus size:
// bonus units = the level's Bonus target units (grant guideline table) x multiplier. A cycle with no listed rating is ME.
export const RATINGS = {
  DNME: { label: "Does Not Meet Expectations", score: 1, multiplier: 0 },
  MME: { label: "Meets Most Expectations", score: 2, multiplier: 0.5 },
  ME: { label: "Meets Expectations", score: 3, multiplier: 1 },
  EE: { label: "Exceeds Expectations", score: 4, multiplier: 1.25 },
  GEE: { label: "Greatly Exceeds Expectations", score: 5, multiplier: 1.5 },
} as const;
export type RatingCode = keyof typeof RATINGS;
export const RATING_CODES = Object.keys(RATINGS) as RatingCode[];
export const DEFAULT_RATING: RatingCode = "ME";

// Bonus target is 30% of half the level's annual Refresher guideline (the half-year amount, rounded as before), so
// Bonus units per cycle is unchanged by the move to annual Refreshers and always smaller than the Refresher.
export const BONUS_REFRESH_FRACTION = 0.3;
export const BONUS_BASE_SHARE = 0.1;

// Bonus (and rating) eligibility: hired at least this many months before the cycle effective date.
export const BONUS_ELIGIBILITY_MONTHS = 6;

// Levels are whole numbers, L1 to L8. New-hire grant guideline by level in USD. Only used to calibrate the token guideline
// table (USD / reference price); grants themselves are set in token units.
export const LEVEL_GUIDELINE_USD: Record<string, number> = {
  L1: 20_000, L2: 40_000, L3: 80_000, L4: 120_000, L5: 200_000, L6: 280_000, L7: 360_000, L8: 450_000,
};
export const LEVELS = Object.keys(LEVEL_GUIDELINE_USD);
export const levelNum = (level: string) => Number(level.slice(1));
export function guideline(level: string): number {
  const g = LEVEL_GUIDELINE_USD[level];
  if (g === undefined) throw new Error(`Unknown level ${level} (use L1 to L8)`);
  return g;
}

// Promotion grant (level increase only), issued ON the promotion date. It is always bigger than a
// Refresher at the new level, to signal the level change: units = the Refresher it replaces, computed at the new level
// on the promotion date with the same person-base floor, taper fill and smoothing, x PROMOTION_UPLIFT, rounded up to
// 10 TOKEN_UNITs, i.e. 0.001 token (2x). The table's Promotion row (the smallest possible Promotion grant into a
// level) = that level's Refresher row x PROMOTION_UPLIFT, so it is always above the level's Refresher row.
// The Promotion grant is not a floor for later Refreshers: the next Refresher is the normal one at the new level, floored
// only at the pre-uplift Refresher the Promotion grant replaced (replacedRefresher).
export const PROMOTION_UPLIFT = 2;
export const promotionUnits = (refresher: number) => ceilUnits(refresher * PROMOTION_UPLIFT, 10);
// The pre-uplift Refresher behind a Promotion grant (Refreshers are multiples of 0.001, so with a 2x uplift this is exact).
export const replacedRefresher = (promotionGrantUnits: number) => floorUnits(promotionGrantUnits / PROMOTION_UPLIFT, 10);

// Annual grant: one Refresher OR one Promotion grant per person every ANNUAL_GRANT_MONTHS.
// - First Refresher: the first review cycle at least REFRESH_MIN_TENURE_MONTHS after hire; then every 12 months on
//   that same cycle month.
// - A promotion (uplevel, on a review cycle date) gets a Promotion grant that same day. It replaces the next Refresher
//   that would fall in the 12 months after the promotion; the annual cycle restarts 12 months after the promotion date,
//   on that month (Maya: promoted May 1, 2026, no Nov 2026 Refresher, next Refresher May 1, 2027). A promotion may come
//   less than 12 months after the previous Refresher; promotions themselves are at least 12 months apart.
// Refresher base = guideline(current level) x REFRESH_SHARE_PER_YEAR, so it rises with level. A Refresher is never below
// the previous Refresher (after a promotion: the pre-uplift Refresher the Promotion grant replaced, not the Promotion
// grant itself). Downlevels get no grant; the refresher follows the new level. Merits never change the level.
export const REFRESH_SHARE_PER_YEAR = 0.2;
export const REFRESH_MIN_TENURE_MONTHS = 12;
export const ANNUAL_GRANT_MONTHS = 12;
// The person's next Refresher cycle: 12 months after the last annual grant (Refresher or Promotion), or the first cycle
// 12+ months after hire.
export function annualGrantCycle(hireDate: string, lastAnnual?: string | null): string {
  if (lastAnnual) return addMonths(lastAnnual, ANNUAL_GRANT_MONTHS);
  const from = addMonths(hireDate, REFRESH_MIN_TENURE_MONTHS);
  return cycleDates(from, addMonths(from, 6))[0];
}
// The level a person was promoted from if an uplevel takes effect on `date`; else null.
export function promotionOn(events: { date: string; event: string; level: string }[], date: string): string | null {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const i = sorted.findIndex((s, k) => k > 0 && s.date === date && s.event === "promotion" && levelNum(s.level) > levelNum(sorted[k - 1].level));
  return i < 0 ? null : sorted[i - 1].level;
}

// Grant guideline table: units per level for each grant type, derived from the USD guidelines above at a reference price.
// - Hire = guideline(level); Refresher (annual) = guideline x REFRESH_SHARE_PER_YEAR;
//   Promotion (into the level) = the level's rounded Refresher units x PROMOTION_UPLIFT (L1: none, nothing below it);
//   Bonus target (per cycle, before the rating multiplier) = 30% of (guideline x BONUS_BASE_SHARE), rounded first.
// - Each USD amount / reference price, rounded (in TOKEN_UNITs of 0.0001 token): Bonus target down to 0.0001; others to the
//   nearest 0.01 from 0.1 token up, else the nearest 0.005 (never below 0.005).
// Reference price = average daily close over the 6 months before a cycle date (lib/model/guidelines.ts).
// The first calibration is the May 1, 2021 cycle (the cycle on or before the first hire in the sample, Jun 1, 2021).
// At each later cycle, if the reference price differs from the last calibration's by more than
// RECALIBRATION_THRESHOLD (up or down), the whole table is re-derived at the new reference price and applies to grants
// made on that cycle date and after. Existing grants never change.
export const TOKEN_GUIDELINE_TYPES = ["new_hire", "refresh", "promotion", "bonus"] as const;
export type TokenGuidelineType = (typeof TOKEN_GUIDELINE_TYPES)[number];
export type TokenGuidelineTable = Record<string, Record<TokenGuidelineType, number>>;
export const FIRST_CALIBRATION_DATE = "2021-05-01";
export const REFERENCE_WINDOW_MONTHS = 6;
export const RECALIBRATION_THRESHOLD = 0.5;
const roundUnits = (x: number) => (x >= 1000 * TOKEN_UNIT ? roundToUnits(x, 100) : Math.max(50 * TOKEN_UNIT, roundToUnits(x, 50)));
export function tokenGuidelineTable(referencePriceUsd: number): TokenGuidelineTable {
  const out: TokenGuidelineTable = {};
  LEVELS.forEach((L, i) => {
    const refresh = roundUnits((guideline(L) * REFRESH_SHARE_PER_YEAR) / referencePriceUsd);
    out[L] = {
      new_hire: roundUnits(guideline(L) / referencePriceUsd),
      refresh,
      promotion: i ? fixUnits(refresh * PROMOTION_UPLIFT) : 0,
      bonus: floorUnits(roundUnits((guideline(L) * BONUS_BASE_SHARE) / referencePriceUsd) * BONUS_REFRESH_FRACTION),
    };
  });
  return out;
}
// The first table (effective May 1, 2021, reference price $38,507.8227 = average BTC-USD daily close Nov 1, 2020 to
// Apr 30, 2021). A test checks it equals tokenGuidelineTable(38507.8227) and the stored first calibration.
export const TOKEN_GUIDELINE_INITIAL: TokenGuidelineTable = tokenGuidelineTable(38507.8227);

// Hire-grant taper fill for the one annual Refresher: tops the hire tranche in the calendar year the refresher vests
// (12 months after its cycle) up to the 40% peak tranche. Before the first hire tranche year there is no fill; after
// the final tranche the hire share is zero.
export function refresherTaper(hireUnits: number, hireDate: string, cycle: string): number {
  const vestYear = yearOf(addMonths(cycle, vestMonths("refresh")));
  const trancheIndex = vestYear - yearOf(hireDate) - 1;
  if (trancheIndex < 0) return 0;
  const share = NEW_HIRE_VESTING[trancheIndex] ?? 0;
  return floorUnits(hireUnits * Math.max(0, 0.40 - share));
}

// Total for a calendar year = Fiat earned in the year + token vested in the year, each tranche valued at the close on its
// distribution date if distributed by asOf, else at the Average Token Price (TTM, lib/model/prices.ts ttmAverage) as an
// estimate (vested but not yet distributed, rest of the current year, and the forecast year). See derive.ts YearRow.
// Years shown: the current Pacific year Y and the Y+1 forecast.
export const displayYears = (asOf: string) => [yearOf(asOf), yearOf(asOf) + 1];

// Fictional histories are fixed dates, rebased so each scenario lands in the Nov 1, 2026 cycle.
// Valid until the day before the next cycle; after that, rebase personas.ts (a test and a server warning flag it).
export const DATA_VALID_THROUGH = "2027-04-30";

// Fixed sample: the as-of exchange rates (1 USD = x). Source: ECB reference rates via Frankfurter,
// pulled 2026-11-12 for 2025-12-31 (https://api.frankfurter.dev/v1/2025-12-31?base=USD).
export const FX = {
  date: "2025-12-31",
  source: "ECB reference rates via Frankfurter",
  usdTo: { USD: 1, EUR: 0.85106, GBP: 0.74264, CAD: 1.3692 } as Record<string, number>,
};
export const CURRENCIES = ["USD", "EUR", "GBP", "CAD"] as const;
export type Currency = (typeof CURRENCIES)[number];

// Smoothing: the Refresher (also the one a Promotion grant replaces, before the uplift) is sized so token vesting in its
// vest year reaches 103% of the prior calendar year's scheduled vesting.
export const ANNUAL_VEST_GROWTH = 0.03;
export function smoothingAmount(hireDate: string, cycle: string, scheduled: { vest_date: string; units: number }[]): number {
  const vestYear = yearOf(addMonths(cycle, vestMonths("refresh")));
  if (vestYear < yearOf(hireDate) + 2) return 0;
  const total = (year: number) => sumUnits(scheduled.filter(v => yearOf(v.vest_date) === year).map((v) => v.units));
  return Math.max(0, ceilUnits(total(vestYear - 1) * (1 + ANNUAL_VEST_GROWTH) - total(vestYear), 10));
}
// Rounded up to 10 TOKEN_UNITs (0.001 token).
export function refresherUnits(base: number, fill: number, previous: number, smoothing: number): number {
  return ceilUnits(Math.max(base + fill, previous, smoothing), 10);
}
