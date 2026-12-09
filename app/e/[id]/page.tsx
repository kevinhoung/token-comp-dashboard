import { distributionDateAverage } from "@/lib/model/prices";
import Link from "next/link";
import type { Metadata } from "next";
import { loadEmployee, pickCurrency } from "@/lib/viewer";
import { carry, pickYear, type SP } from "@/lib/params";
import { Shell } from "@/components/Shell";
import { PageHead } from "@/components/PageHead";
import { YearBars } from "@/components/YearBars";
import { YearSelector } from "@/components/YearSelector";
import { VestingCard } from "@/components/VestingCard";
import { LifecycleCard } from "@/components/LifecycleCard";
import { InfoPopover } from "@/components/InfoPopover";
import { TipBody } from "@/components/TipBody";
import { InfoTip } from "@/components/InfoTip";
import { Change } from "@/components/Change";
import { TokenMark } from "@/components/TokenMark";
import { RatingCard } from "@/components/RatingCard";
import { show, showUsd, signedMoney, units, pct, price, yearLabel } from "@/lib/format";
import { convert } from "@/lib/model/derive";
import { displayYears } from "@/lib/model/config";
import { fmtDate, yearOf } from "@/lib/model/dates";
import { DISCLAIMER, TOKEN_DEFS, VALUATION, VALUED_AT, forecastGrants, vestingSummary } from "@/lib/explain";
import { getTables } from "@/lib/data";
import { TOKEN_SYMBOL } from "@/lib/token";
export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function Overview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params; const sp = await searchParams;
  const { viewer, model: m, source, isManager, asOf } = await loadEmployee(id);
  const { tables } = await getTables();
  const pay = m.employee.pay_currency, ccy = pickCurrency(sp.ccy, pay), year = pickYear(sp.year, asOf);
  const S = (v: number) => show(v, pay, ccy);
  const Y = yearOf(asOf), shown = displayYears(asOf);
  const fy = m.years.filter((r) => shown.includes(r.year));
  const y = m.years.find((r) => r.year === year) ?? m.years.at(-1)!;
  const ch = m.changes[y.year];
  // Projected cycle grants that vest in the forecast year (only those are counted in it).
  const fcGrants = forecastGrants(m.projected, Y + 1);
  const P = m.price, w = m.worthToday;
  const q = carry(sp);
  const dist = m.years.map((r) => distributionDateAverage(r.year, asOf));
  const legend = <>
    <div className="legend-row dk">
      <span><i className="sw" style={{ background: "#5B6478" }} />Fiat</span><span><i className="sw" style={{ background: "#5B8CFF" }} />{TOKEN_SYMBOL} Vested</span><span><i className="sw pj" />Projected / Estimate</span><span><i className="sw fc" />Forecast (F)</span>{m.years[0].partial ? <span>* Partial Year</span> : null}
    </div>
    
  </>;
  return (
    <Shell viewer={viewer} employeeId={id} active="overview" isManager={isManager} managesSomeone={tables.employees.some((e) => e.manager_id === viewer.employee_id)} crumb="Overview" source={source} ccyQuery={q} status={m.statusPill} asOf={asOf}>
      <PageHead m={m} ccy={ccy} />
      <section className="hero" aria-label="Total Compensation">
        <div className="pane total">
          <div className="pane-h">
            <span className="eyebrow">
              Total Compensation · {yearLabel(y)}
              <InfoPopover label="What Total Compensation Includes">
                <TipBody text={VALUATION} />
                <span className="mut small">{DISCLAIMER}</span>
              </InfoPopover>
            </span>
          </div>
          <div className="big">{S(y.total)}</div>
          <div className="chips">
            {ch ? <><Change dk neutral={y.forecast} dir={Math.sign(ch.total)} text={`${signedMoney(convert(ch.total, pay, ccy), ccy)} · ${pct(ch.pct)}`} /><span className="vs">vs {ch.vs}</span></> : <span className="vs">First Year</span>}
            {y.forecast ? <span className="pill neu dk">Forecast</span> : null}
            {y.current ? <span className="pill neu dk pj-pill">Projected</span> : null}
          </div>
          {y.current ? (
            <div className="split" aria-label="To Date and Projected">
              <span className="split-bar" aria-hidden><i style={{ width: `${y.total ? ((y.fiat_to_date + y.token_value_to_date) / y.total) * 100 : 0}%` }} /></span>
              <span className="split-row"><span>To Date <b>{S(y.fiat_to_date + y.token_value_to_date)}</b></span><span className="pj">Projected <b>{S(y.fiat_projected + y.token_value_projected)}</b></span></span>
            </div>
          ) : null}
          {/* One short line per row; the detail lines sit behind the (i). */}
          <div className="legend">
            <div className="lgrow"><i style={{ background: "#5B6478" }} /><span>{y.forecast ? "Fiat (Current Rate)" : y.current ? "Fiat (to Date + Rest of Year)" : y.partial ? "Fiat (Partial Year)" : "Fiat"}
              <InfoTip id="tc-fiat" label="About Fiat">{y.current ? <>{S(y.fiat_to_date)} to date + {S(y.fiat_projected)} projected.<br /></> : null}
                {y.forecast ? "Today's annual salary for the full year." : "Salary earned in the year, day by day at the rate in effect each day."}</InfoTip></span><b>{S(y.fiat)}</b></div>
            <div className="lgrow"><i style={{ background: "#5B8CFF" }} /><span>{y.forecast ? `${TOKEN_SYMBOL} to Vest (Forecast)` : y.current ? `${TOKEN_SYMBOL} Vested + to Vest` : `${TOKEN_SYMBOL} Vested`}
              <InfoTip id="tc-token" label={`About ${TOKEN_SYMBOL}`}><strong className="tt-h">{y.forecast ? `${TOKEN_SYMBOL} to Vest (${y.year} Forecast)` : `${TOKEN_SYMBOL} in ${y.year}`}</strong>
                {y.token_units_actual > 0 ? <span className="tip-r"><span>Distributed · {units(y.token_units_actual)} {TOKEN_SYMBOL}</span><b>{S(y.token_value_actual)}</b></span> : null}
                {(y.token_pending_payouts ?? []).filter(p => p.units > 0).map(p => <span className="tip-r" key={p.date}><span>Vested · pays out {fmtDate(p.date)} · {units(p.units)} {TOKEN_SYMBOL}</span><b>{showUsd(p.units * m.ttm.price_usd, ccy)} est.</b></span>)}
                {y.token_units_projected > 0 ? <span className="tip-r"><span>{y.forecast ? `To vest in ${y.year} (forecast)` : `Still to vest in ${y.year}`} · {units(y.token_units_projected)} {TOKEN_SYMBOL}</span><b>{showUsd(y.token_units_projected * m.ttm.price_usd, ccy)} est.</b></span> : null}
                <span className="tip-s">Payouts land on the first quarter-end at least 1 month after vesting.</span></InfoTip></span><b>{S(y.token_value)}</b></div>
          </div>
          <div className="price-note"><TokenMark size={12} variant="white" /><span>{VALUED_AT}
            <InfoTip id="tc-ttm" label={`About ${TOKEN_SYMBOL} Valuation`}>Distributed {TOKEN_SYMBOL} uses the {TOKEN_SYMBOL} close on its distribution date. Estimates use the Average {TOKEN_SYMBOL} Price (TTM): {price(m.ttm.price_usd)}, the average daily {TOKEN_SYMBOL} close over the 12 months to {fmtDate(asOf)}. TTM = trailing twelve months.</InfoTip></span></div>
          {y.forecast ? <div className="price-note plain"><span>Forecast Assumptions
            <InfoTip id="tc-fc" label="About the Forecast">Today’s Fiat salary; no merit raise or promotion. Scheduled vests{fcGrants ? ` plus ${fcGrants}` : ""}.</InfoTip></span></div> : null}
        </div>
        <div className="pane byyear">
          <div className="pane-h">
            <span className="eyebrow">By Year · Fiat + {TOKEN_SYMBOL} Vested</span>
            <YearSelector years={fy} selected={y.year} base={`/e/${id}`} query={{ ccy: sp.ccy as string, tour: sp.tour as string }} dark />
          </div>
          {/* Price line: Avg token Price at Distributions (quarter-end closes); same basis as the bars' distributed token. */}
          <div className="only-d"><YearBars dist={dist} years={m.years} pay={pay} ccy={ccy} selected={y.year} dark legend={legend} /></div><div className="only-m"><YearBars dist={dist} years={m.years} pay={pay} ccy={ccy} selected={y.year} dark compact legend={legend} /></div>
        </div>
      </section>

      <section className="card stat" aria-label="Key Numbers">
        <div><span className="eyebrow">Annual Fiat</span><b>{S(m.salaryHistory.filter((s) => s.effective_date <= asOf).at(-1)!.annual_salary)}</b><small>As of {fmtDate(asOf)}</small></div>
        <div><span className="eyebrow">{TOKEN_SYMBOL} Vested to Date<InfoTip id="def-ov-vested" label="About Vested"><TipBody text={TOKEN_DEFS.vested} /></InfoTip></span><b>{units(m.status.vested)}</b><small>Worth {showUsd(w.vested_usd, ccy)} · {units(w.vested_units)} · valued on Distribution Dates{w.estimated ? " (estimated)" : ""}</small></div>
        <div><span className="eyebrow">Unvested {TOKEN_SYMBOL}<InfoTip id="def-ov-unvested" label="About Unvested"><TipBody text={TOKEN_DEFS.unvested} /></InfoTip></span><b>{units(m.status.unvested)}</b><small>Worth {showUsd(w.unvested_usd, ccy)} · {units(w.unvested_units)} × Present {TOKEN_SYMBOL} Price</small></div>
        <div><span className="eyebrow">Next Vest</span><b>{m.status.next_vest ? units(m.status.next_vest.units) : "None"}</b><small>{m.status.next_vest ? `${fmtDate(m.status.next_vest.date)} · ≈ ${showUsd(m.status.next_vest.units * P.price_usd, ccy)} at Present ${TOKEN_SYMBOL} Price` : "All grants vested"}</small></div>
      </section>

      <div className="grid2">
        <RatingCard rating={m.rating} employeeId={id} />
        <VestingCard bands={m.bands} priceUsd={P.price_usd} ccy={ccy} forecastYear={Y + 1} fcGrants={fcGrants} summary={vestingSummary(m, Y + 1)} calibrations={m.grantCalibrations} />
      </div>
      <LifecycleCard steps={m.steps} events={m.timeline} asOf={asOf} priceUsd={P.price_usd} ccy={ccy} id="lc-ov" action={<Link className="linkbtn" href={`/e/${id}/token${q}`}>Open {TOKEN_SYMBOL} →</Link>} />
    </Shell>
  );
}
