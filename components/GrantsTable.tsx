"use client";
// Grants table with a "View Agreement" side sheet. Sample data: no documents are attached.
// Shows the first 5 grants in the chosen order, newest first by default (Show All / Show Fewer), sorted Newest or Oldest First, filtered by grant type.
import { useEffect, useState } from "react";
import type { GrantRow } from "@/lib/model/derive";
import { GRANT_LABEL, GRANT_SHORT, units } from "@/lib/format";
import { RATINGS } from "@/lib/model/config";
import { TokenMark } from "./TokenMark";
import { EVENT_COLOR } from "@/lib/colors";
import { vestingText } from "@/lib/markers";

// Grant Cadence row: when this grant type is made and how long it takes to vest.
const CADENCE_BY_TYPE: Record<string, string> = {
  new_hire: "One-time at hire. Vests over 4 years (30/40/20/10).",
  bonus: "Every 6 months (May 1 / Nov 1). Vests 100% at 6 months.",
  refresh: "Yearly. Vests 100% at 12 months.",
  promotion: "At promotion, in place of the next Refresher. Vests 100% at 12 months.",
};
import { CADENCE_RULE, PROMOTION_SET_BY, REFRESHER_SET_BY } from "@/lib/explain";

import { TipBody } from "./TipBody";
import { InfoPopover } from "./InfoPopover";
import { TOKEN_SYMBOL } from "@/lib/token";
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (s: string) => { const [y, m, dd] = s.split("-").map(Number); return `${M[m - 1]} ${dd}, ${y}`; };
const n = units; // fractional token amounts (lib/format.ts)
const RECENT = 5;
const FILTERS = [["all", "All"], ["new_hire", "Hire"], ["promotion", "Promotion"], ["bonus", "Bonus"], ["refresh", "Refresher"]] as const;

export function GrantsTable({ grants, ccy }: { grants: GrantRow[]; ccy: string }) {
  const [open, setOpen] = useState<GrantRow | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const [type, setType] = useState<string>("all");
  const [newest, setNewest] = useState(true);
  const [all, setAll] = useState(false);
  const matching = grants.filter((g) => g.grant_type in GRANT_LABEL && (type === "all" || g.grant_type === type))
    .sort((a, b) => b.grant_date.localeCompare(a.grant_date) || b.grant_id.localeCompare(a.grant_id)); // newest first
  const ordered = newest ? matching : [...matching].reverse();
  const rows = all ? ordered : ordered.slice(0, RECENT); // first 5 in the chosen order (default: the 5 most recent)
  return (
    <>
      <div className="gt-tools">
        <div className="chips" role="group" aria-label="Filter by grant type">
          {FILTERS.map(([k, label]) => <button key={k} type="button" className="chip-btn" aria-pressed={type === k} onClick={() => setType(k)}>{label}</button>)}
        </div>
        <span className="sp" />
        <button type="button" className="chip-btn" aria-label={`Sort: ${newest ? "Newest First" : "Oldest First"}. Activate to switch.`} onClick={() => setNewest(!newest)}>
          <span className="chip-k">Sort</span>{newest ? "Newest First" : "Oldest First"}
        </button>
      </div>
      <div className="tbl grants">
        <table>
          <thead><tr><th>Grant Date</th><th className="hide-m">Upcoming Distribution Date</th><th className="r">Token Grant</th><th className="r">Vested</th><th className="r hide-m">Unvested</th><th className="r hide-m">Distributed</th><th>Next Vest</th><th className="r">View Agreement</th></tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.grant_id}>
                <td>{d(g.grant_date)}<span className="gtype"><i className="sw" style={{ background: EVENT_COLOR[g.grant_type] }} />{GRANT_LABEL[g.grant_type]}</span></td>
                <td className="hide-m">{g.upcoming_distribution_date ? d(g.upcoming_distribution_date) : <span className="mut">None</span>}</td>
                <td className="r">{n(g.units)}</td>
                <td className="r">{n(g.vested_units)}</td>
                <td className="r hide-m">{n(g.unvested_units)}</td>
                <td className="r hide-m">{n(g.distributed_units)}</td>
                <td className="nv">{g.next_vest ? <><span className="nv-units">{n(g.next_vest.units)}</span><span className="mut small nv-date">{d(g.next_vest.date)}</span></> : <span className="nv-units mut">Fully Vested</span>}</td>
                <td className="r"><button type="button" className="linkbtn" onClick={() => setOpen(g)}>View Agreement</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length ? null : <p className="mut small gt-empty">No grants of this type.</p>}
      </div>
      {matching.length > RECENT ? (
        <div className="gt-more"><button type="button" className="linkbtn" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show Fewer" : `Show All (${matching.length})`}</button><span className="mut small">{rows.length} of {matching.length} shown</span></div>
      ) : null}
      {open ? (
        <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && setOpen(null)}>
          <aside className="sheet" role="dialog" aria-modal="true" aria-label="Grant Agreement">
            <div className="ct"><TokenMark size={22} /><h2>{GRANT_LABEL[open.grant_type]}</h2><span className="sp" /><button type="button" className="btn ghost" onClick={() => setOpen(null)}>Close</button></div>
            <span className="tag" style={{ alignSelf: "flex-start" }}><i />Fictional sample data</span>
            <dl>
              <dt>Grant ID</dt><dd>{open.grant_id}</dd>
              <dt>Grant Date</dt><dd>{d(open.grant_date)}</dd>
              {open.cycle ? <><dt>Comp Cycle</dt><dd>{open.cycle}</dd></> : null}
              <dt>Units</dt><dd>{n(open.units)} {TOKEN_SYMBOL}</dd>
              {open.grant_type === "refresh" || open.grant_type === "promotion" ? <><dt>Calculation</dt><dd><TipBody text={open.grant_type === "refresh" ? REFRESHER_SET_BY : PROMOTION_SET_BY} /></dd></> : open.level ? <><dt>Calculation</dt><dd>{open.level} {GRANT_SHORT[open.grant_type]} guideline{open.grant_type === "bonus" && open.rating ? ` × ${RATINGS[open.rating]?.label ?? open.rating} (${RATINGS[open.rating]?.multiplier ?? ""}x)` : ""}</dd></> : null}
              <dt>Grant Cadence</dt><dd><InfoPopover label="When grants are made"><TipBody text={CADENCE_RULE} more /></InfoPopover> {CADENCE_BY_TYPE[open.grant_type] ?? "Each grant type has its own schedule."}</dd>
              <dt>Vesting</dt><dd>{vestingText(open.grant_type)}</dd>
            </dl>
            <div><div className="eyebrow" style={{ marginBottom: 8 }}>Vesting Schedule</div>
              <div className="rowlist tranches">{open.tranches.map((t) => <div key={t.date}><span>{d(t.date)}</span><span className="mut">{t.vested ? "Vested" : "Vests"}</span><span className="mut">{t.distributed ? "Distributed" : "pays out"} {d(t.distribution_date)}</span><b>{n(t.units)}</b></div>)}</div>
            </div>
            <div className="nodoc">Sample: no document attached. In production this opens the signed grant agreement from the equity system of record.</div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
