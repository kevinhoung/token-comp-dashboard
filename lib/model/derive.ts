import { annualGrantCycle, fixUnits, refresherTaper, refresherUnits, replacedRefresher, smoothingAmount, sumUnits } from "./config.ts";
// Derives the page model from raw tables. Same code runs on BigQuery rows and the static tables.
// asOf (Pacific "today") is always passed in; nothing here reads the clock.
import { BONUS_ELIGIBILITY_MONTHS, FX, RATINGS, cycleDates, distributionDate, latestCycle,
  reviewLabel, vestMonths, levelNum, type RatingCode } from "./config.ts";
import { addDays, addMonths, dayNum, daysInYear, yearOf, ymd } from "./dates.ts";
import { calibrations, guidelineUnits, tokenGuidelines, tableOn } from "./guidelines.ts";
import { PRICE_HISTORY, closeOnOrBefore, ttmAverage } from "./prices.ts";
import type { Employee, Grant, GrantType, RawTables, SalaryEvent } from "./types.ts";

export { distributionDate };

// Present price: the last close of the bundled BTC-USD daily series (lib/data.ts currentPrice).
export interface TokenPrice { date: string; price_usd: number; source: string }
export const GRANT_TYPES: GrantType[] = ["new_hire", "promotion", "bonus", "refresh"];

// Calendar year. Total = Fiat earned in the year + token vested in the year (attributed to its VEST year), valued per tranche:
// distributed by asOf (distribution date <= asOf) = units x the token close on its own distribution date (actual);
// vested but not yet distributed, still to vest, and all projected/forecast units = units x Average Token Price (TTM, ending asOf) (estimate).
// Past years: *_to_date = full, *_projected = 0. Current year: to date (through asOf) + projected rest of year.
// Forecast year (Y+1): *_to_date = 0, all projected (current Fiat rate, scheduled vests + projected cycle grants at target).
export interface YearRow {
  year: number;
  current: boolean;              // the asOf year (in progress)
  forecast: boolean;             // years after the asOf year
  partial: boolean;              // hired during the year
  fiat: number;                  // pay currency, whole units, day-prorated full-year (estimate for current/forecast)
  salary: number;                // alias of fiat (kept while the pages move to `fiat`)
  fiat_to_date: number;
  fiat_projected: number;        // fiat - fiat_to_date
  token_units: number;            // token vested (or scheduled/projected to vest) in the year
  token_units_to_date: number;
  token_units_projected: number;
  token_value: number;            // pay currency, fixed FX rate: token_value_actual + token_value_estimate
  token_value_to_date: number;    // units vested through asOf (distributed at their distribution-date close, the rest at TTM)
  token_value_projected: number;  // token_value - token_value_to_date
  token_units_actual: number;     // units distributed by asOf
  token_units_estimate: number;   // token_units - token_units_actual
  token_value_actual: number;     // distributed units x close on each tranche's distribution date
  token_value_estimate: number;   // remaining units x Average Token Price (TTM)
  total: number;                 // fiat + token_value
  by_type: Record<GrantType, number>; // token units by grant type (only the four known types)
  token_units_vested_pending: number; // tranches vesting in the year, vested by asOf but not yet distributed
  token_pending_payouts: { date: string; units: number }[]; // those units by distribution date, ascending
  estimate: boolean;             // anything in the year valued at TTM or projected (token estimate, projected Fiat, forecast)
}
export interface TrancheRow { date: string; units: number; vested: boolean; distribution_date: string; distributed: boolean }
export interface GrantRow extends Grant {
  vested_units: number;
  unvested_units: number;
  distributed_units: number;
  next_vest: { date: string; units: number } | null;
  next_distribution: { date: string; units: number } | null; // this grant's units in the next batch after asOf
  upcoming_distribution_date: string | null;
  tranches: TrancheRow[];
}
// One grant's part of a vesting bar or a vest date: units vesting, the vest dates, and whether it is a projected cycle grant.
export interface VestPart { grant_type: GrantType; grant_date: string; units: number; vest_dates: string[]; projected: boolean }
export interface TimelineEvent {
  date: string;
  kind: "hire" | "merit" | "promotion" | "downlevel" | "grant" | "vest";
  label: string;
  salary: number;       // annual salary in effect after the event (pay currency)
  vested_to_date: number;
  distributed_to_date: number;
  grant?: { type: string; units: number };
  vest_units?: number;
  vest_parts?: VestPart[]; // vest events: units by grant
}
export interface StatusPill { kind: "promotion" | "downlevel" | "rating"; label: string; cycle: string } // cycle = effective date
export interface RatingCard {
  cycle_date: string; period_label: string; // "Nov 2026 Review"
  code: RatingCode; label: string; score: number; multiplier: number;
}
export interface FiatStep {
  date: string; kind: SalaryEvent["event"]; from: number | null; to: number; pct: number | null; title: string; level: string;
}
// Vested token: distributed tranches at the close on their distribution date (when the employee gets control); vested but
// not yet distributed tranches at the Average Token Price (TTM) as an estimate.
export interface WorthToday {
  vested_units: number;          // distributed_units + pending_units
  vested_avg_price_usd: number;  // vested_usd / vested_units
  vested_usd: number;            // distributed_usd + pending_usd
  distributed_units: number;
  distributed_usd: number;       // sum(units x close on distribution date)
  pending_units: number;         // vested by asOf, distribution date after asOf
  pending_usd: number;           // pending_units x ttm_price_usd (estimate)
  pending_payouts: { date: string; units: number }[]; // pending units by distribution date, ascending
  ttm_price_usd: number;
  unvested_units: number;
  current_price_usd: number;
  unvested_usd: number;          // unvested units x Present Token Price
  estimated: boolean;            // pending_units > 0, or a distribution date after the saved price history used the current quote
}
export interface YearChange {
  vs: number; total: number; pct: number; fiat: number; salary: number; token: number; token_units: number;
  new_grant_units: number; new_grant_units_prev: number;
}
export interface EmployeeModel {
  employee: Employee;
  manager: Employee | null;
  reports: Employee[];
  asOf: string;
  salaryHistory: SalaryEvent[];
  price: TokenPrice;
  ttm: { price_usd: number; days: number; from: string; to: string }; // Average Token Price (TTM) for not-yet-distributed and forecast tokens
  years: YearRow[];               // every calendar year from hire through Y+1
  bands: { year: number; forecast: boolean; by_type: Record<GrantType, number>; parts: VestPart[] }[]; // vesting by grant type, through the last vest
  grants: GrantRow[];
  status: {
    granted: number; vested: number; unvested: number;
    distributed: number; vested_undistributed: number;
    vested_prior_year_end: number;
    next_vest: { date: string; units: number } | null;
    next_distribution: { date: string; units: number } | null; // next batch after asOf
    schedule: { date: string; units: number }[];
    batches: { date: string; units: number; distributed: boolean }[];
  };
  worthToday: WorthToday;
  statusPill: StatusPill | null;
  rating: RatingCard | null;
  ratingHistory: RatingCard[];
  fiatSteps: FiatStep[];
  timeline: TimelineEvent[];
  projected: { grant_type: GrantType; grant_date: string; units: number; vest_date: string }[];
  grantCalibrations: { effective_date: string; reference_price_usd: number }[]; // Grant guideline tables behind this person's grants
  steps: { date: string; granted: number; vested: number; distributed: number }[];
  changes: Record<number, YearChange>; // full year vs full year (current = full-year estimate)
}

const round = (x: number) => Math.round(x);
export const usdToPay = (usd: number, ccy: string) => usd * FX.usdTo[ccy];

// Fiat earned in a calendar year, day-weighted: each day earns (rate in effect that day) / days in the year.
// Days before hire earn nothing. from/to (inclusive) limit the days counted.
export function fiatEarned(events: { effective_date: string; annual_salary: number }[], hire: string, year: number,
  from?: string, to?: string): number {
  const ev = [...events].sort((a, b) => a.effective_date.localeCompare(b.effective_date));
  let start = ymd(year, 1, 1), end = ymd(year, 12, 31);
  for (const s of [hire, from]) if (s && s > start) start = s;
  if (to && to < end) end = to;
  let total = 0;
  for (let cur = start; cur <= end;) {
    const rate = ev.filter((e) => e.effective_date <= cur).at(-1);
    const next = ev.find((e) => e.effective_date > cur);
    const segEnd = next && next.effective_date <= end ? addDays(next.effective_date, -1) : end;
    if (rate) total += rate.annual_salary * (dayNum(segEnd) - dayNum(cur) + 1);
    cur = addDays(segEnd, 1);
  }
  return total / daysInYear(year);
}

// Units by date, ascending.
const byDate = (rows: { date: string; units: number }[]) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.date, fixUnits((m.get(r.date) ?? 0) + r.units));
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, units]) => ({ date, units }));
};
// Vested token (vest date <= asOf). Distributed by asOf: units x the close on the distribution date (the same close as
// YearRow token_value_actual; a date after the saved history uses the current quote, flagged estimated). Vested but not
// yet distributed: units x Average Token Price (TTM), an estimate.
export function vestedWorth(tranches: { vest_date: string; units: number; distribution_date?: string }[], asOf: string,
  currentPrice: number, ttmPrice = ttmAverage(asOf, currentPrice).price_usd) {
  let du = 0, dusd = 0, pu = 0, estimated = false;
  const pending: { date: string; units: number }[] = [];
  for (const v of tranches) if (v.vest_date <= asOf) {
    const d = v.distribution_date || distributionDate(v.vest_date);
    if (d > asOf) { pu = fixUnits(pu + v.units); pending.push({ date: d, units: v.units }); continue; }
    const c = d <= PRICE_HISTORY.last ? closeOnOrBefore(d) : null;
    du = fixUnits(du + v.units); dusd += v.units * (c ? c.close : currentPrice); estimated ||= !c;
  }
  const cents = (x: number) => Math.round(x * 100) / 100;
  const distributed_usd = cents(dusd), pending_usd = cents(pu * ttmPrice), units = fixUnits(du + pu);
  const vested_usd = cents(distributed_usd + pending_usd);
  return { vested_units: units, vested_usd, vested_avg_price_usd: units ? Math.round((vested_usd / units) * 10_000) / 10_000 : 0,
    distributed_units: du, distributed_usd, pending_units: pu, pending_usd, pending_payouts: byDate(pending),
    ttm_price_usd: ttmPrice, estimated: estimated || pu > 0 };
}

const ratingCard = (cycle_date: string, code: RatingCode): RatingCard =>
  ({ cycle_date, period_label: reviewLabel(cycle_date), code, ...RATINGS[code] });
const zeroTypes = (): Record<GrantType, number> => ({ new_hire: 0, promotion: 0, bonus: 0, refresh: 0 });
const isType = (t: string | undefined): t is GrantType => !!t && (GRANT_TYPES as string[]).includes(t);

export function deriveEmployee(t: RawTables, id: string, price: TokenPrice, asOf: string): EmployeeModel {
  const employee = t.employees.find((e) => e.employee_id === id);
  if (!employee) throw new Error("not found");
  const ccy = employee.pay_currency;
  const Y = yearOf(asOf), lastYear = Y + 1;
  const salaryHistory = t.salary.filter((s) => s.employee_id === id).sort((a, b) => a.effective_date.localeCompare(b.effective_date));
  const known = salaryHistory.filter((s) => s.effective_date <= asOf);
  const grants = t.grants.filter((g) => g.employee_id === id).sort((a, b) => a.grant_date.localeCompare(b.grant_date));
  const vest = t.vesting.filter((v) => v.employee_id === id)
    .map((v) => ({ ...v, distribution_date: v.distribution_date || distributionDate(v.vest_date) }))
    .sort((a, b) => a.vest_date.localeCompare(b.vest_date));
  const ratings = (t.ratings ?? []).filter((r) => r.employee_id === id && r.cycle_date <= asOf)
    .sort((a, b) => a.cycle_date.localeCompare(b.cycle_date));

  const typeOf = new Map<string, string>(grants.map((g) => [g.grant_id, g.grant_type]));
  // Forecast: projected cycle grants after asOf through Y+1 (bonus at target = ME every cycle; the annual refresher on
  // the person's annual cycle),
  // in token units from the guideline table in force on asOf (a future recalibration is not assumed), vesting on the type's
  // schedule (bonus 6 months, refresher 12) and counted in the vest year. Never stored as real grants.
  const cur = known.at(-1) ?? salaryHistory[0];
  const gl = t.guidelines?.length ? t.guidelines : tokenGuidelines(asOf);
  const inForce = tableOn(gl, asOf).table;
  const projected: EmployeeModel["projected"] = [];
  const annual = grants.filter((g) => g.grant_type === "refresh" || g.grant_type === "promotion");
  const lastRefresh = annual.at(-1);
  const hireUnits = grants.find((g) => g.grant_type === "new_hire")?.units ?? 0;
  let previousBase = 0;
  let previousRefresh = 0;
  let previousDate = "";
  for (const refresh of annual) {
    for (const [i, s] of known.entries()) {
      if (!i || s.effective_date <= previousDate || s.effective_date > refresh.grant_date || s.level === known[i - 1].level) continue;
      const nextBase = guidelineUnits(tableOn(gl, s.effective_date).table, "refresh", s.level);
      if (levelNum(s.level) < levelNum(known[i - 1].level)) { previousBase = nextBase; previousRefresh = 0; }
      else previousBase = Math.max(previousBase, nextBase);
    }
    previousBase = Math.max(previousBase, guidelineUnits(tableOn(gl, refresh.grant_date).table, "refresh", refresh.level!));
    // After a Promotion grant the floor is the pre-uplift Refresher it replaced, not the grant (same as rules.ts).
    previousRefresh = refresh.grant_type === "promotion" ? replacedRefresher(refresh.units) : refresh.units;
    previousDate = refresh.grant_date;
  }
  if (lastRefresh) for (const [i, s] of known.entries()) {
    if (!i || s.effective_date <= lastRefresh.grant_date || s.level === known[i - 1].level) continue;
    const nextBase = guidelineUnits(tableOn(gl, s.effective_date).table, "refresh", s.level);
    if (levelNum(s.level) < levelNum(known[i - 1].level)) { previousBase = nextBase; previousRefresh = 0; }
    else previousBase = Math.max(previousBase, nextBase);
  }
  // Refresher on the person's annual cycle (12 months after the last Refresher or Promotion grant). A known promotion
  // already has its Promotion grant (issued on the promotion date); no future promotion is assumed.
  let nextAnnual = annualGrantCycle(employee.hire_date, lastRefresh?.grant_date);
  for (const c of cycleDates(ymd(Y, 1, 1), ymd(lastYear, 12, 31))) {
    if (c <= asOf) continue;
    if (c >= addMonths(employee.hire_date, BONUS_ELIGIBILITY_MONTHS))
      projected.push({ grant_type: "bonus", grant_date: c, units: guidelineUnits(inForce, "bonus", cur.level), vest_date: addMonths(c, vestMonths("bonus")) });
    if (c === nextAnnual) {
      previousBase = Math.max(previousBase, guidelineUnits(inForce, "refresh", cur.level));
      previousRefresh = refresherUnits(previousBase, refresherTaper(hireUnits, employee.hire_date, c), previousRefresh, smoothingAmount(employee.hire_date, c, [...vest, ...projected]));
      projected.push({ grant_type: "refresh", grant_date: c, units: previousRefresh, vest_date: addMonths(c, vestMonths("refresh")) });
      nextAnnual = annualGrantCycle(employee.hire_date, c);
    }
  }
  // Calibrations behind this person's grants (effective date and reference price), oldest first.
  const usedDates = new Set(grants.map((g) => g.guideline_date).filter(Boolean));
  const grantCalibrations = calibrations(gl).filter((c) => usedDates.has(c.effective_date));
  const known4 = vest.filter((v) => isType(typeOf.get(v.grant_id))); // unknown grant types are dropped
  const byType = (y: number) => {
    const o = zeroTypes();
    for (const v of known4) if (yearOf(v.vest_date) === y) { const k = typeOf.get(v.grant_id) as GrantType; o[k] = fixUnits(o[k] + v.units); }
    for (const p of projected) if (yearOf(p.vest_date) === y) o[p.grant_type] = fixUnits(o[p.grant_type] + p.units);
    return o;
  };
  const gById = new Map(grants.map((g) => [g.grant_id, g]));
  const partsIn = (y: number): VestPart[] => {
    const m = new Map<string, VestPart>();
    for (const v of known4) if (yearOf(v.vest_date) === y) {
      const g = gById.get(v.grant_id)!;
      const p = m.get(v.grant_id) ?? { grant_type: g.grant_type, grant_date: g.grant_date, units: 0, vest_dates: [], projected: false };
      p.units = fixUnits(p.units + v.units); p.vest_dates.push(v.vest_date); m.set(v.grant_id, p);
    }
    const out = [...m.values()];
    for (const p of projected) if (yearOf(p.vest_date) === y)
      out.push({ grant_type: p.grant_type, grant_date: p.grant_date, units: p.units, vest_dates: [p.vest_date], projected: true });
    return out.sort((a, b) => a.grant_date.localeCompare(b.grant_date));
  };
  const hireYear = yearOf(employee.hire_date);
  const P = price.price_usd;
  const ttm = ttmAverage(asOf, P), PT = ttm.price_usd;
  const years: YearRow[] = [];
  for (let y = hireYear; y <= lastYear; y++) {
    const full = fiatEarned(known, employee.hire_date, y);
    const td = y < Y ? full : y > Y ? 0 : fiatEarned(known, employee.hire_date, y, undefined, asOf);
    const fiat = round(full), fiat_to_date = round(td);
    const bt = byType(y);
    const units = sumUnits(Object.values(bt));
    const utd = y < Y ? units : y > Y ? 0 : known4.filter((v) => yearOf(v.vest_date) === y && v.vest_date <= asOf).reduce((a, v) => fixUnits(a + v.units), 0);
    // Actual: tranches vesting in y and distributed by asOf, at the close on their own distribution date (may be in y + 1).
    let ua = 0, usdA = 0;
    for (const v of known4) if (yearOf(v.vest_date) === y && v.distribution_date <= asOf) {
      const c = closeOnOrBefore(v.distribution_date);
      if (c) { ua = fixUnits(ua + v.units); usdA += v.units * c.close; }
    }
    const token_value_actual = round(usdToPay(usdA, ccy)), token_value_estimate = round(usdToPay(fixUnits(units - ua) * PT, ccy));
    const token_value = token_value_actual + token_value_estimate;
    const token_value_to_date = utd === units ? token_value : round(usdToPay(usdA + fixUnits(utd - ua) * PT, ccy));
    const pend = known4.filter((v) => yearOf(v.vest_date) === y && v.vest_date <= asOf && v.distribution_date > asOf);
    const token_pending_payouts = byDate(pend.map((v) => ({ date: v.distribution_date, units: v.units })));
    years.push({ year: y, current: y === Y, forecast: y > Y, partial: y === hireYear && employee.hire_date > ymd(y, 1, 1),
      fiat, salary: fiat, fiat_to_date, fiat_projected: fiat - fiat_to_date,
      token_units: units, token_units_to_date: utd, token_units_projected: fixUnits(units - utd),
      token_value, token_value_to_date, token_value_projected: token_value - token_value_to_date,
      token_units_actual: ua, token_units_estimate: fixUnits(units - ua), token_value_actual, token_value_estimate,
      total: fiat + token_value, by_type: bt,
      token_units_vested_pending: sumUnits(pend.map((v) => v.units)), token_pending_payouts,
      estimate: y > Y || fixUnits(units - ua) > 0 || fiat - fiat_to_date > 0 });
  }
  const lastVestYear = Math.max(lastYear, ...vest.map((v) => yearOf(v.vest_date)));
  const bands = [];
  for (let y = Math.min(hireYear + 1, Y); y <= lastVestYear; y++) bands.push({ year: y, forecast: y > Y, by_type: byType(y), parts: partsIn(y) });

  const grantRows: GrantRow[] = grants.map((g) => {
    const tr = vest.filter((v) => v.grant_id === g.grant_id);
    const sum = (f: (v: (typeof tr)[number]) => boolean) => sumUnits(tr.filter(f).map((v) => v.units));
    const nx = tr.find((v) => v.vest_date > asOf);
    const nd = tr.map((v) => v.distribution_date).filter((d) => d > asOf).sort()[0];
    const vested_units = sum((v) => v.vest_date <= asOf);
    return { ...g, vested_units, unvested_units: fixUnits(g.units - vested_units),
      distributed_units: sum((v) => v.distribution_date <= asOf),
      next_vest: nx ? { date: nx.vest_date, units: nx.units } : null,
      next_distribution: nd ? { date: nd, units: sum((v) => v.distribution_date === nd) } : null,
      upcoming_distribution_date: nd ?? null,
      tranches: tr.map((v) => ({ date: v.vest_date, units: v.units, vested: v.vest_date <= asOf,
        distribution_date: v.distribution_date, distributed: v.distribution_date <= asOf })) };
  });

  const granted = sumUnits(grants.filter((g) => g.grant_date <= asOf).map((g) => g.units));
  const vestedAt = (d: string) => sumUnits(vest.filter((v) => v.vest_date <= d).map((v) => v.units));
  const distributedAt = (d: string) => sumUnits(vest.filter((v) => v.distribution_date <= d).map((v) => v.units));
  const vestedTotal = vestedAt(asOf), distributedTotal = distributedAt(asOf);
  const vested_prior_year_end = vestedAt(ymd(Y - 1, 12, 31));
  const group = (key: "vest_date" | "distribution_date") => {
    const m = new Map<string, number>();
    for (const v of vest) m.set(v[key], fixUnits((m.get(v[key]) ?? 0) + v.units));
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, units]) => ({ date, units }));
  };
  const schedule = group("vest_date").filter((s) => s.date > asOf);
  const batches = group("distribution_date").map((b) => ({ ...b, distributed: b.date <= asOf }));
  const nextBatch = batches.find((b) => !b.distributed);
  const unvestedUnits = fixUnits(granted - vestedTotal);
  const vw = vestedWorth(vest, asOf, P, PT);

  // Timeline: hire, salary changes, grants and vests, with salary, vested and distributed to date at each point.
  const ev: TimelineEvent[] = [];
  const salAt = (d: string) => { let r = salaryHistory[0].annual_salary; for (const s of salaryHistory) if (s.effective_date <= d) r = s.annual_salary; return r; };
  const at = (d: string) => ({ vested_to_date: vestedAt(d), distributed_to_date: distributedAt(d) });
  for (const s of salaryHistory)
    ev.push({ date: s.effective_date, kind: s.event, label: s.event === "hire" ? `Hire · ${s.job_title}, ${s.level}` : s.event === "promotion" ? `Promotion · ${s.job_title}, ${s.level}` : s.event === "downlevel" ? `Downlevel · ${s.job_title}, ${s.level}` : `Merit · ${s.level}`,
      salary: s.annual_salary, ...at(s.effective_date) });
  const typeLabel: Record<string, string> = { new_hire: "Hire Grant", promotion: "Promotion Grant", bonus: "Bonus Grant", refresh: "Refresher Grant" }; // = GRANT_LABEL in lib/format.ts
  for (const g of grants) if (isType(g.grant_type))
    ev.push({ date: g.grant_date, kind: "grant", label: typeLabel[g.grant_type], salary: salAt(g.grant_date),
      ...at(g.grant_date), grant: { type: g.grant_type, units: g.units } });
  const vestDates = [...new Set(vest.map((v) => v.vest_date))].sort();
  for (const d of vestDates) {
    const on = vest.filter((v) => v.vest_date === d);
    const u = sumUnits(on.map((v) => v.units));
    const vest_parts = on.filter((v) => gById.has(v.grant_id) && isType(gById.get(v.grant_id)!.grant_type)).map((v) => {
      const g = gById.get(v.grant_id)!;
      return { grant_type: g.grant_type, grant_date: g.grant_date, units: v.units, vest_dates: [d], projected: false };
    });
    ev.push({ date: d, kind: "vest", label: d <= asOf ? "Vest" : "Upcoming Vest", salary: salAt(d), ...at(d), vest_units: u, vest_parts });
  }
  ev.sort((a, b) => a.date.localeCompare(b.date));

  const dates = [...new Set([employee.hire_date, ...grants.map((g) => g.grant_date), ...vestDates, ...vest.map((v) => v.distribution_date)])].sort();
  const steps = dates.map((d) => ({ date: d, granted: sumUnits(grants.filter((g) => g.grant_date <= d).map((g) => g.units)),
    vested: vestedAt(d), distributed: distributedAt(d) }));

  // Status pill for the viewed employee: a promotion/downlevel effective on the latest cycle, else the latest rating.
  const lc = latestCycle(asOf);
  const move = known.find((s) => s.effective_date === lc && (s.event === "promotion" || s.event === "downlevel"));
  const lastRating = ratings.filter((r) => r.rating in RATINGS).at(-1);
  const statusPill: StatusPill | null = move ? { kind: move.event as "promotion" | "downlevel", label: move.event === "promotion" ? "Promotion" : "Downlevel", cycle: lc }
    : lastRating ? { kind: "rating", label: RATINGS[lastRating.rating].label, cycle: lastRating.cycle_date } : null;
  const ratingHistory = ratings.filter((r) => r.rating in RATINGS).map((r) => ratingCard(r.cycle_date, r.rating));

  const fiatSteps: FiatStep[] = known.map((s, i) => {
    const from = i ? known[i - 1].annual_salary : null;
    return { date: s.effective_date, kind: s.event, from, to: s.annual_salary, pct: from ? (s.annual_salary - from) / from : null,
      title: s.job_title, level: s.level };
  });

  const grantUnitsIn = (y: number) => sumUnits([...grants.filter((g) => yearOf(g.grant_date) === y && isType(g.grant_type)).map((g) => g.units),
    ...projected.filter((p) => yearOf(p.grant_date) === y).map((p) => p.units)]);
  const changes: EmployeeModel["changes"] = {};
  for (const r of years) {
    const p = years.find((x) => x.year === r.year - 1);
    if (!p) continue;
    changes[r.year] = { vs: p.year, total: r.total - p.total, pct: p.total ? (r.total - p.total) / p.total : 0,
      fiat: r.fiat - p.fiat, salary: r.fiat - p.fiat, token: r.token_value - p.token_value, token_units: fixUnits(r.token_units - p.token_units),
      new_grant_units: grantUnitsIn(r.year), new_grant_units_prev: grantUnitsIn(p.year) };
  }

  return {
    employee,
    manager: t.employees.find((e) => e.employee_id === employee.manager_id) ?? null,
    reports: t.employees.filter((e) => e.manager_id === id),
    asOf, salaryHistory, price, ttm, years, bands, grants: grantRows,
    status: { granted, vested: vestedTotal, unvested: unvestedUnits, distributed: distributedTotal,
      vested_undistributed: fixUnits(vestedTotal - distributedTotal), vested_prior_year_end,
      next_vest: schedule[0] ?? null, next_distribution: nextBatch ? { date: nextBatch.date, units: nextBatch.units } : null,
      schedule, batches },
    worthToday: { vested_units: vw.vested_units, vested_avg_price_usd: vw.vested_avg_price_usd, vested_usd: vw.vested_usd,
      distributed_units: vw.distributed_units, distributed_usd: vw.distributed_usd, pending_units: vw.pending_units,
      pending_usd: vw.pending_usd, pending_payouts: vw.pending_payouts, ttm_price_usd: vw.ttm_price_usd,
      unvested_units: unvestedUnits, current_price_usd: P, unvested_usd: Math.round(unvestedUnits * P * 100) / 100, estimated: vw.estimated },
    statusPill,
    rating: ratingHistory.at(-1) ?? null,
    ratingHistory,
    fiatSteps,
    timeline: ev, steps, changes, projected, grantCalibrations,
  };
}

// Display conversion from pay currency to the chosen currency at the fixed FX rate.
export const convert = (amount: number, from: string, to: string) =>
  from === to ? Math.round(amount) : Math.round((amount / FX.usdTo[from]) * FX.usdTo[to]);
export const lastVestDate = (m: EmployeeModel) =>
  m.grants.flatMap((g) => g.tranches.map((t) => t.date)).sort().at(-1) ?? addMonths(m.asOf, 1);
