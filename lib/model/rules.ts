// Turns persona specs into raw tables (the same shape as the BigQuery tables), as known on asOf.
import {
  BONUS_ELIGIBILITY_MONTHS, CYCLE_EFFECTIVE_MONTH_DAYS, DEFAULT_RATING, FX, MIN_MONTHS_BETWEEN_MERITS, MIN_MONTHS_BETWEEN_PROMOTIONS,
  MIN_MONTHS_PROMOTION_TO_MERIT, NEW_HIRE_VESTING, RATINGS, annualGrantCycle, cycleDates, cycleLabel, promotionOn, promotionUnits,
  distributionDate, levelNum, vestMonths, refresherTaper, refresherUnits, smoothingAmount, fixUnits, floorUnits, sumUnits,
  type RatingCode,
} from "./config.ts";
import { addMonths, addYears } from "./dates.ts";
import { guidelineUnits, tokenGuidelines, tableOn } from "./guidelines.ts";
import { lastSavedClose, priceOrEstimate } from "./prices.ts";
import type { PersonaSpec } from "./personas.ts";
import type { Distribution, Employee, Grant, GrantType, TokenGuideline, PerformanceRating, RawTables, SalaryEvent, Tranche } from "./types.ts";

export { cycleDates, distributionDate };

// Tranches: floor each to TOKEN_UNIT (0.0001 token), remainder in the last one.
export function splitTranches(units: number, shares: readonly number[]): number[] {
  const out = shares.map((s) => floorUnits(units * s));
  out[out.length - 1] = fixUnits(out[out.length - 1] + units - sumUnits(out));
  return out;
}

export const toUsd = (amount: number, ccy: string) => amount / FX.usdTo[ccy];

export function salaryOn<T extends { date: string }>(events: T[], date: string): T {
  let cur = events[0];
  for (const e of events) if (e.date <= date) cur = e;
  return cur;
}

// One batch per employee and distribution date.
export function batchDistributions(tranches: Tranche[]): Distribution[] {
  const m = new Map<string, Distribution>();
  for (const v of tranches) {
    const key = `${v.employee_id}|${v.distribution_date}`;
    const b = m.get(key) ?? { distribution_id: `${v.employee_id}_d${v.distribution_date.replaceAll("-", "")}`,
      employee_id: v.employee_id, distribution_date: v.distribution_date, units: 0, tranche_count: 0, is_sample: true };
    b.units = fixUnits(b.units + v.units); b.tranche_count += 1;
    m.set(key, b);
  }
  return [...m.values()].sort((a, b) => a.employee_id.localeCompare(b.employee_id) || a.distribution_date.localeCompare(b.distribution_date));
}

// Model check: no two promotions (uplevels) within MIN_MONTHS_BETWEEN_PROMOTIONS of each other.
export function checkPromotionSpacing(p: PersonaSpec): void {
  const ups = p.salary.filter((s) => s.event === "promotion").map((s) => s.date).sort();
  // The Promotion grant is issued on the promotion date, which must be a review cycle date.
  for (const d of ups) if (!(CYCLE_EFFECTIVE_MONTH_DAYS as readonly string[]).includes(d.slice(5))) throw new Error(`${p.id}: promotion ${d} is not on a review cycle date`);
  for (let i = 1; i < ups.length; i++)
    if (ups[i] < addMonths(ups[i - 1], MIN_MONTHS_BETWEEN_PROMOTIONS))
      throw new Error(`${p.id}: promotions ${ups[i - 1]} and ${ups[i]} are less than ${MIN_MONTHS_BETWEEN_PROMOTIONS} months apart`);
}
// Model check: merits at most once per MIN_MONTHS_BETWEEN_MERITS, and none within MIN_MONTHS_PROMOTION_TO_MERIT after a promotion.
export function checkMeritSpacing(p: PersonaSpec): void {
  const merits = p.salary.filter((s) => s.event === "merit").map((s) => s.date).sort();
  for (let i = 1; i < merits.length; i++)
    if (merits[i] < addMonths(merits[i - 1], MIN_MONTHS_BETWEEN_MERITS))
      throw new Error(`${p.id}: merits ${merits[i - 1]} and ${merits[i]} are less than ${MIN_MONTHS_BETWEEN_MERITS} months apart`);
  for (const up of p.salary.filter((s) => s.event === "promotion").map((s) => s.date))
    for (const m of merits) if (m > up && m <= addMonths(up, MIN_MONTHS_PROMOTION_TO_MERIT))
      throw new Error(`${p.id}: merit ${m} is within ${MIN_MONTHS_PROMOTION_TO_MERIT} months after the ${up} promotion`);
}

// Grants are never reduced or clawed back: each is set once, on its grant date, in token units from the guideline table in force
// then; a later recalibration only changes grants made on or after its effective date.
// Cadence: Bonus at every cycle once eligible; an annual Refresher, or a Promotion grant on the promotion date that
// replaces the next Refresher and restarts the annual cycle (config.ts annualGrantCycle).
// currentPrice is only used for value_usd of a grant dated after the saved price history (flagged price_estimated).
export function buildPersona(p: PersonaSpec, asOf: string, currentPrice = lastSavedClose(),
  guidelines: TokenGuideline[] = tokenGuidelines(asOf)): RawTables {
  checkPromotionSpacing(p);
  checkMeritSpacing(p);
  const known = p.salary.filter((s) => s.date <= asOf); // events after asOf are not known yet
  const empty: RawTables = { employees: [], salary: [], grants: [], vesting: [], ratings: [], distributions: [] };
  if (!known.length) return empty;
  const last = known[known.length - 1];
  const employee: Employee = {
    employee_id: p.id, display_name: p.name, initials: p.initials, job_title: last.title, level: last.level,
    location: p.location, pay_currency: p.currency, scenario: p.scenario, hire_date: p.hire, manager_id: p.manager,
    manager_name: p.managerName ?? null, work_email: p.email, is_sample: true,
  };
  const salary: SalaryEvent[] = known.map((s) => ({
    employee_id: p.id, effective_date: s.date, event: s.event, job_title: s.title, level: s.level,
    annual_salary: s.amount, is_sample: true,
  }));
  const grants: Grant[] = [];
  const vesting: Tranche[] = [];
  const ratings: PerformanceRating[] = [];
  let n = 0;
  let previousBase = 0;
  let previousRefresh = 0; // the last Refresher (after a Promotion grant, the pre-uplift Refresher it replaced): the never-decrease floor
  let previousRefreshDate = "";
  const tranche = (grant_id: string, vest_date: string, units: number): Tranche =>
    ({ grant_id, employee_id: p.id, vest_date, distribution_date: distributionDate(vest_date), units, is_sample: true });
  // Units come from the grant guideline table in force on the grant date (level, type and, for Bonus, the rating).
  const add = (type: GrantType, date: string, level: string, cycle: string | null, opts: { rating?: RatingCode; fromLevel?: string } = {}) => {
    const g = tableOn(guidelines, date);
    let units = guidelineUnits(g.table, type, level, opts);
    if (type === "refresh" || type === "promotion") {
      // The annual grant: the Refresher at the current level (person base floor, hire taper fill, previous Refresher,
      // smoothing). A Promotion grant replaces it: that Refresher x PROMOTION_UPLIFT. The floor carried forward is the
      // pre-uplift Refresher, so the next Refresher is not floored at the Promotion grant.
      for (const [i, s] of known.entries()) {
        if (!previousRefreshDate || !i || s.date <= previousRefreshDate || s.date > date || s.level === known[i - 1].level) continue;
        const nextBase = guidelineUnits(tableOn(guidelines, s.date).table, "refresh", s.level);
        if (levelNum(s.level) < levelNum(known[i - 1].level)) { previousBase = nextBase; previousRefresh = 0; }
        else previousBase = Math.max(previousBase, nextBase);
      }
      previousBase = Math.max(previousBase, guidelineUnits(g.table, "refresh", level));
      previousRefreshDate = date;
      const refresher = refresherUnits(previousBase, refresherTaper(grants[0].units, p.hire, date), previousRefresh, smoothingAmount(p.hire, date, vesting));
      units = type === "promotion" ? promotionUnits(refresher) : refresher;
      previousRefresh = refresher;
    }
    if (units <= 0) return;
    const q = priceOrEstimate(date, currentPrice);
    const grant_id = `${p.id}_g${++n}`;
    grants.push({ grant_id, employee_id: p.id, grant_type: type, grant_date: date, cycle, level,
      rating: type === "bonus" ? opts.rating ?? DEFAULT_RATING : null, guideline_date: g.effective_date,
      value_usd: Math.round(units * q.price_usd * 100) / 100, grant_price_usd: q.price_usd, ...(q.estimated ? { price_estimated: true } : {}),
      units, is_sample: true });
    if (type === "new_hire") splitTranches(units, NEW_HIRE_VESTING).forEach((u, i) => vesting.push(tranche(grant_id, addYears(date, i + 1), u)));
    else vesting.push(tranche(grant_id, addMonths(date, vestMonths(type)), units));
  };

  add("new_hire", p.hire, known[0].level, null); // the table in force on the hire date
  // Every company cycle (May 1 and Nov 1): rating + bonus once eligible. On a promotion date: the Promotion grant, which
  // replaces the next Refresher and restarts the annual cycle. Else on the person's annual cycle: a Refresher.
  let lastAnnual: string | null = null;
  for (const c of cycleDates(addMonths(p.hire, 1), asOf)) {
    const label = cycleLabel(c);
    const level = salaryOn(known, c).level; // after a downlevel, the lower level's units
    if (c >= addMonths(p.hire, BONUS_ELIGIBILITY_MONTHS)) {
      const rating = p.ratings?.[c] ?? DEFAULT_RATING;
      ratings.push({ employee_id: p.id, cycle_date: c, rating, is_sample: true });
      if (RATINGS[rating].multiplier > 0) add("bonus", c, level, label, { rating });
    }
    const fromLevel = promotionOn(known, c);
    if (fromLevel) add("promotion", c, level, label, { fromLevel });
    else if (c === annualGrantCycle(p.hire, lastAnnual)) add("refresh", c, level, label);
    else continue;
    lastAnnual = c;
  }
  return { employees: [employee], salary, grants, vesting, ratings, distributions: batchDistributions(vesting) };
}

export function buildAll(personas: PersonaSpec[], asOf: string, currentPrice?: number): RawTables {
  const guidelines = tokenGuidelines(asOf);
  const all: RawTables = { employees: [], salary: [], grants: [], vesting: [], ratings: [], distributions: [], guidelines };
  for (const p of personas) {
    const t = buildPersona(p, asOf, currentPrice, guidelines);
    all.employees.push(...t.employees); all.salary.push(...t.salary);
    all.grants.push(...t.grants); all.vesting.push(...t.vesting);
    all.ratings.push(...t.ratings); all.distributions.push(...t.distributions);
  }
  return all;
}
