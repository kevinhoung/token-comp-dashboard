import Link from "next/link";
import type { Metadata } from "next";
import { requireViewer } from "@/lib/viewer";
import { Shell } from "@/components/Shell";
import { Change } from "@/components/Change";
import { deriveEmployee } from "@/lib/model/derive";
import { money, pct } from "@/lib/format";
import { yearOf } from "@/lib/model/dates";
import { lastChange } from "@/lib/team";
import { one, type SP } from "@/lib/params";
import { TOKEN_SYMBOL } from "@/lib/token";
export const metadata: Metadata = { title: "My Team" };
export const dynamic = "force-dynamic";

export default async function Team({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams; const tour = one(sp.tour);
  const { viewer, tables, source, price, asOf } = await requireViewer();
  const reports = tables.employees.filter((e) => e.manager_id === viewer.employee_id);
  const t = tour ? `?tour=${tour}` : "";
  const cur = yearOf(asOf), next = cur + 1;
  return (
    <Shell viewer={viewer} active="team" managesSomeone={reports.length > 0} crumb="My Team" source={source} ccyQuery={t} asOf={asOf}>
      <div><h1>My Team</h1><p className="sub">Your direct reports&apos; pay and {TOKEN_SYMBOL}, with a 1:1 guide for each.</p></div>
      {reports.length === 0 ? (
        <section className="card"><h3>No Direct Reports</h3><p className="mut" style={{ marginTop: 6 }}>{viewer.display_name} is not a People Manager in this sample, so only their own page is visible.</p>
          <p style={{ marginTop: 12 }}><Link className="btn" href={`/e/${viewer.employee_id}`}>Open My Overview</Link></p></section>
      ) : (
        <section className="card">
          <div className="ct"><h3>Direct Reports</h3></div>
          <div className="tbl people"><table>
            <thead><tr><th>Employee</th><th>Performance Rating</th><th className="hide-m">Last Change</th><th className="hide-m">Level</th><th className="r">{cur} Total</th><th className="r hide-m">Change vs {cur - 1}</th><th className="r hide-m">{next} Forecast</th><th /></tr></thead>
            <tbody>{reports.map((e) => {
              const m = deriveEmployee(tables, e.employee_id, price, asOf);
              const y = m.years.find((r) => r.year === cur), f = m.years.find((r) => r.year === next), c = m.changes[cur];
              return (<tr key={e.employee_id}>
                <td><Link href={`/e/${e.employee_id}${t}`} className="person"><span className="avatar">{e.initials}</span><span><b>{e.display_name}</b><span className="mut small">{e.job_title} · {e.location}</span></span></Link></td>
                <td>{m.rating?.label ?? <span className="mut">No Review Yet</span>}</td>
                <td className="hide-m">{lastChange(m.fiatSteps, asOf) ?? "None"}</td>
                <td className="hide-m">{e.level}</td>
                <td className="r">{y ? money(y.total, e.pay_currency) : <span className="mut">None</span>}</td>
                <td className="r hide-m">{c ? <Change dir={Math.sign(c.total)} text={pct(c.pct)} /> : <span className="mut">New</span>}</td>
                <td className="r hide-m">{f ? money(f.total, e.pay_currency) : <span className="mut">None</span>}</td>
                <td className="r"><Link className="linkbtn" href={`/e/${e.employee_id}/guide${t}`}>1:1 Guide →</Link></td>
              </tr>);
            })}</tbody>
          </table></div>
        </section>
      )}
    </Shell>
  );
}
