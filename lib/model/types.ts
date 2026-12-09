import type { RatingCode } from "./config.ts";

export type GrantType = "new_hire" | "bonus" | "refresh" | "promotion";

export interface Employee {
  employee_id: string;
  display_name: string;
  initials: string;
  job_title: string;
  level: string;
  location: string;
  pay_currency: string;
  hire_date: string;
  manager_id: string | null;
  manager_name?: string | null; // People Manager outside the sample (text only); null when manager_id is set
  scenario: string;
  work_email: string;
  is_sample: true;
}
export interface SalaryEvent {
  employee_id: string;
  effective_date: string;
  event: "hire" | "merit" | "promotion" | "downlevel";
  job_title: string;
  level: string;
  annual_salary: number; // pay currency
  is_sample: true;
}
export interface Grant {
  grant_id: string;
  employee_id: string;
  grant_type: GrantType;
  grant_date: string;
  cycle: string | null; // e.g. "2026-Nov" (effective Nov 1, 2026); null for the new-hire grant
  level: string;             // level the grant is sized for (level on the grant date; the new level for a promotion)
  rating: RatingCode | null; // bonus grants: the cycle rating (units = level Bonus target x multiplier); null otherwise
  guideline_date: string;    // effective date of the grant guideline table used (dim_token_guideline)
  value_usd: number;         // units x grant-date close, for reference only (grants are set in token units, not USD)
  grant_price_usd: number;   // token daily close on the grant date
  price_estimated?: boolean; // true only when the grant date is after the saved price history
  units: number;
  is_sample: true;
}
export interface Tranche {
  grant_id: string;
  employee_id: string;
  vest_date: string;
  distribution_date: string; // quarterly batch date (config.ts distributionDate)
  units: number;
  is_sample: true;
}
// One distribution batch: all of one employee's tranches with the same distribution date.
export interface Distribution {
  distribution_id: string;
  employee_id: string;
  distribution_date: string;
  units: number;
  tranche_count: number;
  is_sample: true;
}
export type Rating = RatingCode;
export interface PerformanceRating {
  employee_id: string;
  cycle_date: string; // review cycle effective date (May 1 or Nov 1)
  rating: Rating;
  is_sample: true;
}
// Grant guideline table (dim_token_guideline): units per level and grant type from a calibration's effective date.
// Bonus units are the target before the rating multiplier; Promotion units are for a promotion into the level.
export interface TokenGuideline {
  effective_date: string;      // review cycle the calibration applies from (grants on and after this date)
  reference_price_usd: number; // average daily close over the 6 months before effective_date
  reference_from: string;      // first and last close in that window
  reference_to: string;
  level: string;
  grant_type: "new_hire" | "refresh" | "promotion" | "bonus";
  units: number;
  is_sample: true;
}
export interface RawTables {
  employees: Employee[];
  salary: SalaryEvent[];
  grants: Grant[];
  vesting: Tranche[];
  ratings: PerformanceRating[];
  distributions: Distribution[];
  guidelines?: TokenGuideline[]; // optional so older BigQuery datasets still load (derive.ts recomputes it)
}
