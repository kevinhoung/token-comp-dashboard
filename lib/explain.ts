// The short computed vesting summary shown with the AI sparkle on the vesting card, plus stat definitions.
import { PROMOTION_UPLIFT } from "./model/config.ts";
import type { EmployeeModel } from "./model/derive";
import { fmtDate, fmtMonth, yearOf } from "./model/dates.ts";
import { GRANT_SHORT, units } from "./format.ts";
import { TOKEN_SYMBOL } from "./token.ts";
// 1-2 sentence summary of `year` vesting vs `year - 1`, computed from the data (which grants finish, what drives the year).
export function vestingSummary(m: Pick<EmployeeModel, "years" | "grants" | "asOf">, year: number): string {
  const y = m.years.find((r) => r.year === year), p = m.years.find((r) => r.year === year - 1);
  if (!y || !p) return "";
  const n = units;
  const dir = y.token_units > p.token_units ? "more than" : y.token_units < p.token_units ? "less than" : "the same as";
  const first = `${year} vesting is ${n(y.token_units)} ${TOKEN_SYMBOL}, ${dir} ${n(p.token_units)} ${TOKEN_SYMBOL} in ${year - 1}.`;
  const done = m.grants.filter((g) => g.tranches.length && g.tranches.at(-1)!.date.startsWith(`${year - 1}-`) && g.grant_type === "new_hire");
  const types = (Object.entries(y.by_type) as [string, number][]).filter(([, u]) => u > 0).sort((a, b) => b[1] - a[1]).map(([t]) => GRANT_SHORT[t]);
  const from = types.length ? ` ${year} vesting comes from ${types.length > 1 ? `${types.slice(0, -1).join(", ")} and ${types.at(-1)}` : types[0]} grants.` : "";
  if (done.length) {
    const end = done[0].tranches.at(-1)!.date;
    return `${first} Your Hire grant ${end <= m.asOf ? "finished" : "finishes"} vesting on ${fmtDate(end)}.`;
  }
  return `${first}${from}`;
}
// The projected cycle grants counted in `year`: only those that vest in it, e.g.
// "the projected May 2027 Bonus grant at target (vests Nov 1, 2027)". Empty when none vest in the year.
export function forecastGrants(projected: EmployeeModel["projected"], year: number): string {
  const inYear = projected.filter((p) => yearOf(p.vest_date) === year);
  if (!inYear.length) return "";
  const items = inYear.map((p) => `${fmtMonth(p.grant_date)} ${GRANT_SHORT[p.grant_type]}`);
  const list = items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0];
  const dates = [...new Set(inYear.map((p) => fmtDate(p.vest_date)))].join(" and ");
  return `the projected ${list} ${items.length > 1 ? "grants" : "grant"} at target (${items.length > 1 ? "vest" : "vests"} ${dates})`;
}
export type TipText = { title: string; lead: string; bullets?: string[]; more?: string[] };
export const RECALIBRATION_RULE: TipText = { title: "When Grant Guidelines Reset", lead: "Grant guidelines are checked at each May 1 and Nov 1 review and reset only after a price move of more than 50%.", bullets: ["The check compares the prior 6-month average price with the price used at the last reset.", "A reset applies to new grants only; existing grants never change.", "After a promotion, Refreshers follow the new level's guideline."] };
export const CADENCE_RULE: TipText = { title: "When Grants Are Made", lead: "Each grant type has its own schedule.", bullets: ["Bonus: May 1 / Nov 1 reviews, from 6 months after hire.", "Refresher: Granted on a yearly cadence.", "Promotion: Replaces the upcoming Refresher."] };
export const PROMOTION_SET_BY: TipText = { title: "Promotion Grant", lead: `${PROMOTION_UPLIFT}× the Refresher it replaces, sized at the new level and rounded up to 0.001 ${TOKEN_SYMBOL}.`, bullets: ["Made on the promotion date.", "Replaces the next Refresher; Refreshers restart 12 months later."] };
export const REFRESHER_SET_BY: TipText = { title: "Refresher", lead: "Your level’s guideline sets the Refresher.", bullets: ["Topped up as the Hire grant vests less each year, aiming for about 3% more yearly vesting.", "The Refresher base does not drop; a downlevel resets it.", "After promotion, Refreshers use the new level’s guideline table."] };
export const VALUATION: TipText = { title: "Total Compensation", lead: "Fiat earned or projected + tokens vesting in the year (distributed or pending distribution).", bullets: [`Distributed ${TOKEN_SYMBOL}: valued at closing price on Distribution Date.`, `Pending ${TOKEN_SYMBOL}: value based upon average ${TOKEN_SYMBOL} price (TTM).`] };
export const VALUED_AT = `Valued at ${TOKEN_SYMBOL} Price on Distribution Dates · Average ${TOKEN_SYMBOL} Price (TTM) for estimates`;
export const DISCLAIMER = "Includes future estimates, accuracy not guaranteed due to fluctuating token prices.";
export const TOKEN_DEFS: Record<string, TipText> = {
  granted: { title: "Granted", lead: "All tokens in vested and unvested grants.", bullets: ["Types: Hire, Bonus, Refresher, Promotion.", `Displayed in units of ${TOKEN_SYMBOL}, not price.`] },
  vested: { title: "Vested", lead: "Tokens you’ve earned, including tokens pending distribution." },
  unvested: { title: "Unvested", lead: "Tokens not fully earned.", bullets: ["Forfeited if you leave before the vest date."] },
  distributed: { title: "Distributed", lead: "Vested tokens distributed to your chosen wallet." },
  price: { title: `${TOKEN_SYMBOL} Price`, lead: `Today’s market price (Present ${TOKEN_SYMBOL} Price).` },
};
// Retained for consumers of the existing text export.
export const VALUATION_FORMULA = `Fiat earned plus ${TOKEN_SYMBOL} vested in the year; distributed ${TOKEN_SYMBOL} uses its Distribution Date close, and estimates use Average ${TOKEN_SYMBOL} Price (TTM).`;
