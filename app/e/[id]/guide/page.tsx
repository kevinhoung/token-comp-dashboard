import Link from "next/link";
import type { Metadata } from "next";
import { loadEmployee, pickCurrency } from "@/lib/viewer";
import { carry, type SP } from "@/lib/params";
import { Shell } from "@/components/Shell";
import { PageHead } from "@/components/PageHead";
import { YearBars } from "@/components/YearBars";
import { VestBands } from "@/components/VestBands";
import { AiSparkle } from "@/components/AiSparkle";
import { RatingCard } from "@/components/RatingCard";
import { show, showUsd, units, GRANT_LABEL } from "@/lib/format";
import { vestingText } from "@/lib/markers";
import { forecastGrants } from "@/lib/explain";
import { AskList } from "@/components/AskList";
import { fmtDate, yearOf } from "@/lib/model/dates";
import { TOKEN_SYMBOL } from "@/lib/token";
export const metadata: Metadata = { title: "1:1 Guide" };
export const dynamic = "force-dynamic";
const EVENT: Record<string, string> = { hire: "Hire", merit: "Merit", promotion: "Promotion", downlevel: "Downlevel" };

export default async function Guide({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params; const sp = await searchParams;
  const { viewer, model: m, source, isManager, asOf } = await loadEmployee(id, { guide: true });
  const pay = m.employee.pay_currency, ccy = pickCurrency(sp.ccy, pay);
  const S = (v: number) => show(v, pay, ccy);
  const next = yearOf(asOf) + 1;
  const yn = m.years.find((y) => y.year === next)!;
  const fc = forecastGrants(m.projected, next);
  // Latest review cycle: the latest cycle grant, rating or pay change on or before today.
  const lc = [...m.grants.filter((g) => g.cycle).map((g) => g.grant_date), ...m.ratingHistory.map((r) => r.cycle_date),
    ...m.fiatSteps.filter((f) => f.kind !== "hire").map((f) => f.date)].filter((d) => d <= asOf).sort().at(-1);
  const gL = m.grants.filter((g) => g.grant_date === lc && g.grant_type in GRANT_LABEL);
  const fi = m.fiatSteps.findIndex((f) => f.date === lc && f.kind !== "hire");
  const fs = fi >= 0 ? m.fiatSteps[fi] : null, prevLevel = fi > 0 ? m.fiatSteps[fi - 1].level : null;
  const q = carry(sp);
  const steps: { t: string; min: string; facts: React.ReactNode; link?: string }[] = [
    { t: "Performance Rating", min: "4 min", facts: <div className="step-card"><RatingCard rating={m.rating} employeeId={id} /></div> },
    { t: lc ? `New Grants · ${fmtDate(lc)}` : "New Grants", min: "3 min", link: `/e/${id}/token${q}`, facts: gL.length
      ? <>{gL.map((g) => <span key={g.grant_id} className="badge">{GRANT_LABEL[g.grant_type]} · {units(g.units)} {TOKEN_SYMBOL} · {vestingText(g.grant_type)} · {showUsd(g.value_usd, ccy)} Value at Grant (spot on grant date)</span>)}</>
      : <span className="mut">No new grants this cycle</span> },
    { t: "New Compensation", min: "4 min", link: `/e/${id}/fiat${q}`, facts: fs && fs.from !== null
      ? <><span className="badge">{S(fs.from)} → {S(fs.to)}</span><span className="badge">Effective {fmtDate(fs.date)}</span>
        {prevLevel && prevLevel !== fs.level ? <span className="badge">{EVENT[fs.kind] ?? fs.kind} · {prevLevel} → {fs.level} · {fs.title}</span> : <span className="badge">{EVENT[fs.kind] ?? fs.kind} · {fs.level}</span>}</>
      : <span className="mut">No change this cycle</span> },
    { t: `${next} Forecast`, min: "4 min", link: `/e/${id}?year=${next}${q ? "&" + q.slice(1) : ""}`, facts: <>
      <span className="badge">Expected Fiat {S(yn.fiat)}</span>
      <span className="badge">Expected {TOKEN_SYMBOL} Vesting {units(yn.token_units)} {TOKEN_SYMBOL} · {S(yn.token_value)} Estimate at Average {TOKEN_SYMBOL} Price (TTM)</span>
      <span className="mut small">Scheduled vests{fc ? ` plus ${fc}` : ""}. Projected grants that vest after {next} are not counted.</span></> },
  ];
  const legend = <div className="legend-row">
    <span><i className="sw" style={{ background: "#9AA3B5" }} />Fiat</span><span><i className="sw" style={{ background: "#0847F7" }} />{TOKEN_SYMBOL} Vested</span><span><i className="sw pj" />Projected / Estimate</span><span><i className="sw fc" />Forecast (F)</span>{m.years[0].partial ? <span>* Partial Year</span> : null}
  </div>;
  return (
    <Shell viewer={viewer} employeeId={id} active="guide" isManager={isManager} managesSomeone crumb="1:1 Guide" source={source} ccyQuery={q} status={m.statusPill} asOf={asOf}>
      <PageHead m={m} title={`1:1 Guide · ${m.employee.display_name}`} ccy={ccy} />
      <div className="chips"><span className="pill neu">Manager Only · {viewer.display_name} is {m.employee.display_name}&apos;s People Manager</span><span className="pill neu">15 Minutes</span></div>
      <div className="grid2 guide-grid">
        <section className="card">
          <div className="ct"><h3>Walk-Through</h3><span className="sp" /><span className="mut small">Facts from the data</span></div>
          <div className="steps">
            {steps.map((s, i) => (
              <div className="step" key={s.t}>
                <span className="n">{i + 1}</span>
                <div>
                  <div className="step-h"><b style={{ margin: 0 }}>{s.t}</b><span className="mut small">{s.min}</span></div>
                  <div className="chips step-facts">{s.facts}</div>
                  {s.link ? <div className="chips"><Link className="linkbtn" href={s.link}>Show on Screen →</Link></div> : null}
                </div>
              </div>
            ))}
          </div>
        </section>
        <div className="col">
          <section className="card"><div className="ct"><h3>Total by Year</h3></div><YearBars years={m.years} pay={pay} ccy={ccy} selected={next - 1} compact legend={legend} /></section>
          <section className="card"><div className="ct"><h3>{TOKEN_SYMBOL} Vesting by Grant Type</h3></div><VestBands bands={m.bands} priceUsd={m.price.price_usd} ccy={ccy} compact /></section>
          <section className="card"><div className="ct"><h3>If They Ask</h3><span className="sp" /><span className="ai-label"><AiSparkle />AI-Drafted</span></div>
            <AskList /></section>
        </div>
      </div>
    </Shell>
  );
}
