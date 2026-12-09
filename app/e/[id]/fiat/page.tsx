import type { Metadata } from "next";
import { loadEmployee, pickCurrency } from "@/lib/viewer";
import { carry, type SP } from "@/lib/params";
import { Shell } from "@/components/Shell";
import { PageHead } from "@/components/PageHead";
import { Change } from "@/components/Change";
import { FiatChart } from "@/components/FiatChart";
import { FiatYears } from "@/components/FiatYears";
import { show, signedMoney, pct } from "@/lib/format";
import { convert } from "@/lib/model/derive";
import { fmtDate, yearOf } from "@/lib/model/dates";
import { getTables } from "@/lib/data";
export const metadata: Metadata = { title: "Fiat" };
export const dynamic = "force-dynamic";
const EVENT: Record<string, string> = { hire: "Hire", merit: "Merit", promotion: "Promotion", downlevel: "Downlevel" };

export default async function Fiat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params; const sp = await searchParams;
  const { viewer, model: m, source, isManager, asOf } = await loadEmployee(id);
  const { tables } = await getTables();
  const pay = m.employee.pay_currency, ccy = pickCurrency(sp.ccy, pay);
  const S = (v: number) => show(v, pay, ccy);
  const hist = m.salaryHistory;
  const now = hist.filter((s) => s.effective_date <= asOf).at(-1)!;
  const Y = yearOf(asOf), cur = m.years.find((y) => y.year === Y);
  const end = `${Y + 1}-12-31`;
  return (
    <Shell viewer={viewer} employeeId={id} active="fiat" isManager={isManager} managesSomeone={tables.employees.some((e) => e.manager_id === viewer.employee_id)} crumb="Fiat" source={source} ccyQuery={carry(sp)} status={m.statusPill} asOf={asOf}>
      <PageHead m={m} ccy={ccy} />
      <div className="grid3">
        <section className="card"><span className="eyebrow">Annual Fiat</span><div className="big lt">{S(now.annual_salary)}</div><span className="mut small">Effective {fmtDate(now.effective_date)} · {now.level}</span></section>
        <section className="card"><span className="eyebrow">Fiat Earned</span><div className="big lt">{S(cur?.fiat_to_date ?? 0)}</div><span className="mut small">{`${Y} to Present`}</span></section>
        <section className="card"><span className="eyebrow">Change Since Hire</span><div className="big lt">{signedMoney(convert(now.annual_salary - hist[0].annual_salary, pay, ccy), ccy)}</div>
          <Change dir={Math.sign(now.annual_salary - hist[0].annual_salary)} text={pct((now.annual_salary - hist[0].annual_salary) / hist[0].annual_salary)} />
          <span className="mut small stat-cap">Hired {fmtDate(m.employee.hire_date)}</span></section>
      </div>
      <section className="card">
        <div className="ct"><div><h3>Fiat Income</h3></div></div>
        <div className="only-d"><FiatChart steps={m.fiatSteps} today={asOf} end={end} ccy={pay} display={ccy} /></div>
        <div className="only-m"><FiatChart steps={m.fiatSteps} today={asOf} end={end} ccy={pay} display={ccy} phone /></div>
      </section>
      <div className="grid2">
        <section className="card">
          <div className="ct"><div><h3>Salary History</h3><p className="q">Reviewed twice a year, May 1 and Nov 1</p></div></div>
          <div className="tbl"><table>
            <thead><tr><th>Effective</th><th>Event</th><th className="hide-m">Title</th><th>Level</th><th className="r">Annual Salary</th><th className="r">Change</th></tr></thead>
            <tbody>{hist.map((s, i) => {
              const prev = hist[i - 1]; const d = prev ? s.annual_salary - prev.annual_salary : 0;
              return (<tr key={s.effective_date}>
                <td>{fmtDate(s.effective_date)}</td><td><span className="badge">{EVENT[s.event] ?? s.event}</span></td><td className="hide-m">{s.job_title}</td><td>{prev && prev.level !== s.level ? <>{prev.level} → <b>{s.level}</b></> : s.level}</td>
                <td className="r">{S(s.annual_salary)}</td>
                <td className="r">{prev ? <Change dir={Math.sign(d)} text={d === 0 ? "Held" : pct(d / prev.annual_salary)} /> : <span className="mut">Start</span>}</td>
              </tr>);
            })}</tbody>
          </table></div>
        </section>
        <section className="card">
          <div className="ct"><div><h3>Fiat Earned by Calendar Year</h3><p className="q">Earned in the year · forecast at the current rate</p></div></div>
          <FiatYears years={m.years} pay={pay} ccy={ccy} />
          {m.years[0].partial ? <p className="mut small" style={{ marginTop: 10 }}>* Partial year from the hire date · prorated by day</p> : null}
        </section>
      </div>
    </Shell>
  );
}
