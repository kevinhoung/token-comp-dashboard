-- Example warehouse schema for the token comp dashboard (BigQuery dialect; fictional sample). Dataset placeholder: comp
-- Raw tables only; totals are derived by lib/model/derive.ts. The app itself runs on the bundled static sample
-- (data/csv/* matches these tables) and does not connect to a warehouse.
CREATE SCHEMA IF NOT EXISTS comp;

CREATE TABLE IF NOT EXISTS comp.dim_employee (
  employee_id STRING NOT NULL, display_name STRING, initials STRING, job_title STRING, level STRING,
  location STRING, pay_currency STRING, hire_date DATE, manager_id STRING,  -- People Manager relation
  manager_name STRING,  -- People Manager outside the sample (text only)
  scenario STRING, work_email STRING, is_sample BOOL NOT NULL);

CREATE TABLE IF NOT EXISTS comp.fct_salary_history (
  employee_id STRING NOT NULL, effective_date DATE, event STRING,  -- hire | merit | promotion | downlevel
  job_title STRING, level STRING, annual_salary NUMERIC, is_sample BOOL NOT NULL);

CREATE TABLE IF NOT EXISTS comp.fct_token_grants (
  grant_id STRING NOT NULL, employee_id STRING NOT NULL,
  grant_type STRING,          -- new_hire | bonus | refresh | promotion
                              -- bonus: possible at every review cycle; refresh: annual, on the person's annual cycle;
                              -- promotion: on the promotion date, replacing the next refresh (the annual cycle
                              -- restarts 12 months after the promotion)
  grant_date DATE, cycle STRING,  -- cycle e.g. "2026-Nov" (effective Nov 1, 2026)
  level STRING,               -- level the grant is set for (the new level for a promotion)
  rating STRING,              -- bonus grants only: the cycle rating (units = level Bonus target x multiplier)
  guideline_date DATE,        -- effective_date of the dim_token_guideline table used
  value_usd NUMERIC,          -- units x grant_price_usd, for reference only (grants are set in token units)
  grant_price_usd NUMERIC,    -- token daily close on the grant date
  price_estimated BOOL,       -- true only if the grant date was after the saved price history
  units NUMERIC, is_sample BOOL NOT NULL);  -- fractional token units (e.g. 0.0412 BTC), 4 decimals

-- Grant guideline table: token units per level (L1-L8) and grant type (new_hire | refresh | promotion | bonus) from
-- effective_date (a May 1 or Nov 1 review cycle). Refresh units are per year (one annual Refresher). Bonus units are
-- the per-cycle target before the rating multiplier; promotion units = 2 x the level's refresh units, the smallest
-- Promotion grant into the level (the grant is 2 x the Refresher it replaces, sized at the new level with floor,
-- taper fill and smoothing, rounded up to 0.001 token). Units are fractional tokens (NUMERIC, 4 decimals). reference_price_usd = average daily close from reference_from to
-- reference_to (the 6 months before effective_date). A new calibration is added only when that average differs from
-- the last calibration's by more than 50%; it applies to grants on and after its date. Existing grants never change.
CREATE TABLE IF NOT EXISTS comp.dim_token_guideline (
  effective_date DATE NOT NULL, reference_price_usd NUMERIC, reference_from DATE, reference_to DATE,
  level STRING NOT NULL, grant_type STRING NOT NULL, units NUMERIC, is_sample BOOL NOT NULL);

-- distribution_date: first calendar quarter-end on or after vest_date + 1 month (lib/model/config.ts).
CREATE TABLE IF NOT EXISTS comp.fct_token_vesting (
  grant_id STRING NOT NULL, employee_id STRING NOT NULL, vest_date DATE, distribution_date DATE,
  units NUMERIC, is_sample BOOL NOT NULL);  -- fractional token units (e.g. 0.0412 BTC), 4 decimals

-- One row per distribution batch: all of one employee's tranches with the same distribution date.
-- Batches dated on or before today are distributed; later ones are scheduled.
CREATE TABLE IF NOT EXISTS comp.fct_token_distribution (
  distribution_id STRING NOT NULL, employee_id STRING NOT NULL, distribution_date DATE,
  units NUMERIC, tranche_count INT64, is_sample BOOL NOT NULL);

-- One rating per review cycle (May 1 and Nov 1, twice a year) once bonus-eligible. rating: DNME | MME | ME | EE | GEE.
CREATE TABLE IF NOT EXISTS comp.fct_performance_rating (
  employee_id STRING NOT NULL, cycle_date DATE, rating STRING, is_sample BOOL NOT NULL);

-- Daily ECB reference rates via Frankfurter (https://api.frankfurter.dev), 1 USD = rate units of currency.
CREATE TABLE IF NOT EXISTS comp.dim_fx_rate (
  rate_date DATE, base STRING, currency STRING, rate NUMERIC, source STRING, is_sample BOOL);

-- Token-USD daily closes used for grant and vest-date prices. The sample ships real BTC-USD daily closes (Coinbase
-- Exchange public candles, UTC day, fetched 2026-12-09).
CREATE TABLE IF NOT EXISTS comp.dim_token_price (
  price_date DATE, price_usd NUMERIC, price_type STRING, is_sample BOOL);
