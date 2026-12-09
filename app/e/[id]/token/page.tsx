import type { Metadata } from "next";
import { loadEmployee, pickCurrency } from "@/lib/viewer";
import { carry, type SP } from "@/lib/params";
import { Shell } from "@/components/Shell";
import { PageHead } from "@/components/PageHead";
import { LifecycleCard } from "@/components/LifecycleCard";
import { GrantsTable } from "@/components/GrantsTable";
import { VestingCard } from "@/components/VestingCard";
import { TokenMark } from "@/components/TokenMark";
import { InfoPopover } from "@/components/InfoPopover";
import { TipBody } from "@/components/TipBody";
import { InfoTip } from "@/components/InfoTip";
import { TOKEN_DEFS, forecastGrants, vestingSummary } from "@/lib/explain";
import { showUsd, units, price as fmtPrice } from "@/lib/format";
import { fmtDate, yearOf } from "@/lib/model/dates";
import { getTables } from "@/lib/data";
import { TOKEN_SYMBOL } from "@/lib/token";
export const metadata: Metadata = { title: TOKEN_SYMBOL };
export const dynamic = "force-dynamic";

export default async function TokenPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params; const sp = await searchParams;
  const { viewer, model: m, source, isManager, asOf } = await loadEmployee(id);
  const { tables } = await getTables();
  const pay = m.employee.pay_currency, ccy = pickCurrency(sp.ccy, pay);
  const w = m.worthToday, P = m.price, Y = yearOf(asOf);
  const fcGrants = forecastGrants(m.projected, Y + 1);
  return (
    <Shell viewer={viewer} employeeId={id} active="token" isManager={isManager} managesSomeone={tables.employees.some((e) => e.manager_id === viewer.employee_id)} crumb={TOKEN_SYMBOL} source={source} ccyQuery={carry(sp)} status={m.statusPill} asOf={asOf}>
      <PageHead m={m} ccy={ccy} />
      <section className="card stat stat5" aria-label={`${TOKEN_SYMBOL} Totals`}>
        <div><span className="eyebrow">Granted<InfoTip id="def-granted" label="About Granted"><TipBody text={TOKEN_DEFS.granted} /></InfoTip></span><b>{units(m.status.granted)}</b></div>
        <div><span className="eyebrow">Vested<InfoTip id="def-vested" label="About Vested"><TipBody text={TOKEN_DEFS.vested} /></InfoTip></span><b>{units(m.status.vested)}</b><small>As of {fmtDate(asOf)}</small></div>
        <div><span className="eyebrow">Unvested<InfoTip id="def-unvested" label="About Unvested"><TipBody text={TOKEN_DEFS.unvested} /></InfoTip></span><b>{units(m.status.unvested)}</b></div>
        <div><span className="eyebrow">Distributed<InfoTip id="def-distributed" label="About Distributed"><TipBody text={TOKEN_DEFS.distributed} /></InfoTip></span><b>{units(m.status.distributed)}</b><small>{m.status.next_distribution ? `Next Distribution ${fmtDate(m.status.next_distribution.date)}: ${units(m.status.next_distribution.units)} ${TOKEN_SYMBOL}` : "No Distribution Scheduled"}</small></div>
        <div><span className="eyebrow"><TokenMark size={12} />{TOKEN_SYMBOL} Price<InfoTip id="def-price" label={`About ${TOKEN_SYMBOL} Price`}><TipBody text={TOKEN_DEFS.price} /></InfoTip></span><b>{fmtPrice(P.price_usd)}</b><small>As of {fmtDate(P.date)} · {P.source}</small></div>
      </section>
      <LifecycleCard steps={m.steps} events={m.timeline} asOf={asOf} priceUsd={P.price_usd} ccy={ccy} id="lc-token" />
      <div className="grid2">
        <VestingCard bands={m.bands} priceUsd={P.price_usd} ccy={ccy} forecastYear={Y + 1} fcGrants={fcGrants} summary={vestingSummary(m, Y + 1)} calibrations={m.grantCalibrations} />
        <section className="card">
          <div className="ct"><h3>What It&apos;s Worth Today</h3><InfoPopover label={`About ${TOKEN_SYMBOL} Value`}><strong className="tt-h">What It&apos;s Worth Today</strong><span>Valued when you receive it, on the Distribution Date.</span><ul className="tt-ul"><li>Distributed: {TOKEN_SYMBOL} close on its Distribution Date.</li><li>Vested · pays out later: Average {TOKEN_SYMBOL} Price (TTM), an estimate.</li><li>Unvested: Present {TOKEN_SYMBOL} Price.</li></ul></InfoPopover></div>
          <div className="rowlist">
            {w.distributed_units > 0 ? <div><span>Distributed</span><span className="mut">{units(w.distributed_units)} {TOKEN_SYMBOL}</span><b>{showUsd(w.distributed_usd, ccy)}</b></div> : null}
            {(w.pending_payouts ?? []).filter(p => p.units > 0).map(p => <div key={p.date}><span>Vested · pays out {fmtDate(p.date)} (estimate)</span><span className="mut">{units(p.units)} {TOKEN_SYMBOL} × Average {TOKEN_SYMBOL} Price (TTM)</span><b>{showUsd(p.units * w.ttm_price_usd, ccy)}</b></div>)}
            <div><span>Unvested</span><span className="mut">{units(w.unvested_units)} {TOKEN_SYMBOL} × Present {TOKEN_SYMBOL} Price</span><b>{showUsd(w.unvested_usd, ccy)}</b></div>
          </div>
          <p className="mut small" style={{ marginTop: 12 }}>Valued when you receive it, on the Distribution Date. Payouts land on the first quarter-end at least 1 month after vesting. Shown in {ccy} at the as-of exchange rate.</p>
        </section>
      </div>
      <section className="card" id="grants">
        <div className="ct"><div><h3>Grants and Agreements</h3><p className="q">Every grant since hire, with its vesting</p></div></div>
        <GrantsTable grants={m.grants} ccy={ccy} />
      </section>
    </Shell>
  );
}
