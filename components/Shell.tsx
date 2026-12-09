import Link from "next/link";
import { Suspense } from "react";
import { TokenMark } from "./TokenMark";
import { PresenterPill } from "./PresenterPill";
import type { Employee } from "@/lib/model/types";
import { fmtDate } from "@/lib/model/dates";
import { PERSONAS } from "@/lib/model/personas";
import { PersonaSwitcher } from "./PersonaSwitcher";
import { StatusPill, type Status } from "./StatusPill";
import { TOKEN_SYMBOL } from "@/lib/token";

type Tab = "overview" | "fiat" | "token" | "guide" | "team";
const I = {
  overview: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>,
  fiat: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /></svg>,
  guide: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4z" /></svg>,
  team: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="3.2" /><path d="M3 19c.8-3 3.2-4.6 6-4.6s5.2 1.6 6 4.6M16 6.5a3 3 0 0 1 0 5.6M18 14.6c1.5.6 2.5 2 3 4.4" /></svg>,
};

export function Shell({ viewer, employeeId, active, isManager, managesSomeone = false, crumb, source, ccyQuery = "", status, asOf, children }: {
  viewer: Employee; employeeId?: string; active: Tab; isManager?: boolean; managesSomeone?: boolean; crumb: string; source: string; ccyQuery?: string; status?: Status | null; asOf?: string; children: React.ReactNode;
}) {
  const id = employeeId ?? viewer.employee_id;
  const tabs: { key: Tab; label: string; href: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "Overview", href: `/e/${id}${ccyQuery}`, icon: I.overview },
    { key: "fiat", label: "Fiat", href: `/e/${id}/fiat${ccyQuery}`, icon: I.fiat },
    { key: "token", label: TOKEN_SYMBOL, href: `/e/${id}/token${ccyQuery}`, icon: <TokenMark size={18} variant={active === "token" ? "blue" : "black"} /> },
  ];
  if (isManager) tabs.push({ key: "guide", label: "1:1", href: `/e/${id}/guide${ccyQuery}`, icon: I.guide });
  if (managesSomeone) tabs.push({ key: "team", label: "Team", href: "/team", icon: I.team });
  const people = PERSONAS.map((p) => ({ id: p.id, name: p.name, initials: p.initials, job_title: p.salary[p.salary.length - 1].title }));
  const current = people.find((p) => p.id === viewer.employee_id) ?? { id: viewer.employee_id, name: viewer.display_name, initials: viewer.initials, job_title: viewer.job_title };
  return (
    <div className="app">
      <nav className="rail" aria-label="Sections">
        <Link href="/" className="brand" aria-label="Token Compensation Dashboard Home" title="Token Compensation Dashboard"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 10.5 12 3.5l8.5 7" /><path d="M5.5 9v11h13V9" /><path d="M9.75 20v-5.5h4.5V20" /></svg></Link>
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} className={`nav${t.key === active ? " on" : ""}`} aria-label={t.label} aria-current={t.key === active ? "page" : undefined} title={t.label}>{t.icon}</Link>
        ))}
      </nav>
      <div className="page">
        <header className="top">
          <span className="crumb"><TokenMark size={16} /> Token Compensation · <b>{crumb}</b></span>
          <span className="tag"><i aria-hidden />Fictional sample data</span>
          <span className="sp" />
          <StatusPill status={status} />
          {process.env.DEMO_PERSONAS !== "off" && <Suspense fallback={null}><PersonaSwitcher current={current} people={people} /></Suspense>}
        </header>
        <main className="main">{children}</main>
        <footer className="foot"><span>Fictional sample data · all people, pay and grants are made up</span>{asOf && <span>Live · {fmtDate(asOf)}</span>}<span className="src">Data: {source}</span></footer>
      </div>
      <nav className="tabbar" aria-label="Sections">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} className={`tb${t.key === active ? " on" : ""}`} aria-current={t.key === active ? "page" : undefined}>{t.icon}<span>{t.label}</span></Link>
        ))}
      </nav>
      <Suspense fallback={null}><PresenterPill /></Suspense>
    </div>
  );
}
