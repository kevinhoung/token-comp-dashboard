"use client";
import { useMemo } from "react";
import { useTip } from "./useTip";
import type { TimelineEvent } from "@/lib/model/derive";
import { GRANT_SHORT, axisUnits, showUsd, units } from "@/lib/format";
import { EVENT_COLOR } from "@/lib/colors";
import { markerRows, vestingText, type Marker } from "@/lib/markers";
import { TOKEN_SYMBOL } from "@/lib/token";
import { zeroTicks } from "@/lib/ticks";

// Granted (dashed cumulative outline), Vested (solid area up to Today) and Unvested (the light gap between them).
// Markers use the shared colors (lib/colors.ts) and the Fiat chart's words for Hire / Promotion / Downlevel, plus Bonus, Refresher and Vest.
// Two marker rows under the x-axis: Grants (events and grants, one marker per date) and Vests (one marker per vest date).
// Future vest dates are hollow markers. Hover or tab to a marker for details; click or tap to pin.
export const MARK_COLOR = EVENT_COLOR;
const MARK_LABEL: Record<string, string> = { hire: "Hire", promotion: "Promotion", downlevel: "Downlevel", bonus: "Bonus", refresh: "Refresher" };

type Step = { date: string; vested: number; granted: number };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const dn = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };

// phone = 320-wide viewBox so 12px SVG text stays about 12px on a 390px screen (implies compact markers).
export function LifecycleChart({ steps, events, asOf, priceUsd, ccy, compact = false, phone = false, id = "lc" }: {
  steps: Step[]; events: TimelineEvent[]; asOf: string; priceUsd: number; ccy: string; compact?: boolean; phone?: boolean; id?: string;
}) {
  const small = compact || phone;
  const W = phone ? 320 : compact ? 640 : 1180, H = (phone ? 262 : compact ? 236 : 390);
  const L = phone ? 40 : compact ? 44 : 56, R = phone ? 58 : compact ? 80 : 96, T = (small ? 28 : 40), B = small ? 72 : 94;
  const start = dn(steps[0].date) - 30, end = dn(steps[steps.length - 1].date) + 60;
  const X = (s: string) => L + ((dn(s) - start) / (end - start)) * (W - L - R);
  const gmax = Math.max(1, ...steps.map((s) => Math.max(s.granted, s.vested))) * 1.12;
  const Y = (v: number) => T + (H - T - B) * (1 - v / gmax);
  const endX = W - R;
  const path = (key: "vested" | "granted", area: boolean) => {
    let d = `M${L},${Y(0)}`; let prev = 0;
    for (const s of steps) { const x = X(s.date); d += ` L${x},${Y(prev)} L${x},${Y(s[key] ?? prev)}`; prev = s[key] ?? prev; }
    d += ` L${endX},${Y(prev)}`;
    return area ? d + ` L${endX},${Y(0)} Z` : d;
  };
  const xToday = Math.max(L, Math.min(endX, X(asOf)));
  const tickYears: number[] = [];
  for (let y = Number(steps[0].date.slice(0, 4)) + 1; y <= Number(steps[steps.length - 1].date.slice(0, 4)) + 1; y++) tickYears.push(y);
  const gt = zeroTicks(gmax);
  // Grant markers take their grant type (a hire grant is a Hire marker, and so on); merits are not marked.
  const marks: Marker[] = useMemo(() => { const r = markerRows(events); return [...r.grants, ...r.vests]; }, [events]);
  const rowY = (row: Marker["row"]) => Y(0) + (row === "grant" ? (small ? 36 : 44) : (small ? 58 : 72));
  const gap = small ? 8 : 10; // spacing between same-date dots in one Grants marker
  const { box, setHover, pinned, setPinned, active, toggle } = useTip();
  const a = active !== null ? marks[active] : null;
  const last = steps[steps.length - 1];
  const vestedNow = steps.filter((s) => s.date <= asOf).at(-1)?.vested ?? 0;
  const nearest = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    let best = 0, bd = Infinity; marks.forEach((m, i) => { const d = Math.abs(X(m.date) - x) + 0.25 * Math.abs(rowY(m.row) - y); if (d < bd) { bd = d; best = i; } });
    return bd < (phone ? 24 : 40) ? best : null;
  };
  const asOfX = Math.max(58, Math.min(W - 58, xToday));
  return (
    <div className="lc" ref={box}>
      <div className="lc-plot">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-labelledby={`${id}-t`}
        onPointerMove={(e) => setHover(nearest(e))} onPointerLeave={() => setHover(null)} onClick={(e) => toggle(nearest(e))}>
        <title id={`${id}-t`}>{`${TOKEN_SYMBOL} Timeline: granted vs vested since hire. ${units(vestedNow)} vested of ${units(last.granted)} granted as of ${fmt(asOf)}.`}</title>
        <defs>
          <clipPath id={`${id}-past`}><rect x="0" y="0" width={xToday - 3} height={H} /></clipPath>
        </defs>
        <rect x={xToday} y={T - 14} width={endX - xToday} height={H - T - B + 14} fill="#F4F6FA" />
        {gt.map((v) => (
          <g key={v}><line x1={L} x2={endX} y1={Y(v)} y2={Y(v)} stroke="#E6E9EF" />
            <text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="12" fill="#5A6170">{axisUnits(v)}</text></g>
        ))}
        <path d={path("granted", true)} fill="rgba(8,71,247,.12)" />
        <path d={path("granted", false)} fill="none" stroke="#0847F7" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d={path("vested", true)} fill="#0847F7" clipPath={`url(#${id}-past)`} />
        <line x1={xToday} x2={xToday} y1={T - 14} y2={Y(0)} stroke="#0E1119" strokeWidth="1" />
        <text x={asOfX} y={T - 20} textAnchor="middle" fontSize="12" fontWeight="600" fill="#0E1119">Today</text>
        <text x={endX + 10} y={Y(last.granted) + 4} fontSize="12" fontWeight="600" fill="#0E1119">{units(last.granted)}</text>
        <text x={endX + 10} y={Y(last.granted) + 19} fontSize="12" fill="#5A6170">Granted</text>
        {tickYears.map((y) => { const x = X(`${y}-01-01`); return x > L - 1 && x < endX + 1 ? <text key={y} x={x} y={Y(0) + 18} textAnchor="middle" fontSize="12" fill="#5A6170">{y}</text> : null; })}
        <text x={L - 8} y={rowY("grant") + 4} textAnchor="end" fontSize={phone ? 10 : 11} fill="#7A8394">Grants</text>
        <text x={L - 8} y={rowY("vest") + 4} textAnchor="end" fontSize={phone ? 10 : 11} fill="#7A8394">Vests</text>
        {marks.map((m, i) => {
          const x = X(m.date), y = rowY(m.row);
          const label = m.row === "vest" ? `${fmt(m.date)}: ${m.items[0].label}, ${units(m.items[0].vest_units ?? 0)} ${TOKEN_SYMBOL}`
            : `${fmt(m.date)}: ${m.items.map((e) => e.grant ? `${e.label}, ${units(e.grant.units)} ${TOKEN_SYMBOL}` : e.label).join("; ")}`;
          return (
            <g key={`${m.row}-${m.date}`} tabIndex={0} role="button" aria-pressed={i === pinned} aria-label={label} className="mark"
              onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(i); } }}>
              {i === active ? <line x1={x} x2={x} y1={T - 6} y2={y} stroke="rgba(14,17,25,.25)" strokeDasharray="2 3" /> : null}
              {i === pinned ? <rect x={x - 10 - (m.kinds.length - 1) * gap / 2} y={y - 10} width={20 + (m.kinds.length - 1) * gap} height="20" rx="10" fill="none" stroke="#0E1119" strokeWidth="1.5" /> : null}
              {m.row === "vest" ? <rect x={x - 3.5} y={y - 3.5} width="7" height="7" transform={`rotate(45 ${x} ${y})`} fill={m.date <= asOf ? MARK_COLOR.vest : "#fff"} stroke={MARK_COLOR.vest} />
                : m.kinds.map((k, j) => <circle key={k} cx={x + (j - (m.kinds.length - 1) / 2) * gap} cy={y} r={k === "promotion" || k === "hire" || k === "downlevel" ? 5.5 : 4.5} fill={MARK_COLOR[k]} stroke="#fff" strokeWidth="1.5" />)}
            </g>
          );
        })}
      </svg>
      {a ? (
        <div className={`tip${pinned !== null ? " pinned" : ""}`} role={pinned !== null ? "dialog" : "tooltip"} aria-label={pinned !== null ? "Event Details" : undefined}
          style={{ left: `clamp(120px, ${(X(a.date) / W) * 100}%, calc(100% - 120px))`, top: `calc(${(4 / H) * 100}% + 4px)` }}>
          {pinned !== null ? <button type="button" className="tip-x" aria-label="Close Details" onClick={() => setPinned(null)}>×</button> : null}
          <div className="tip-d">{fmt(a.date)}</div>
          {a.row === "vest" ? <>
            <div className="tip-t">{a.items[0].label} · {units(a.items[0].vest_units ?? 0)} {TOKEN_SYMBOL} Total</div>
            {a.items[0].vest_parts?.map((p, j) => <div key={j} className="tip-r"><span>{GRANT_SHORT[p.grant_type]} · {units(p.units)} {TOKEN_SYMBOL}</span><b>{showUsd(p.units * priceUsd, ccy)}</b></div>)}
            <div className="tip-n">Value at Present {TOKEN_SYMBOL} Price</div>
          </> : <>
            {a.items.map((e, j) => e.grant
              ? <div key={j}><div className="tip-t">{e.label} · {units(e.grant.units)} {TOKEN_SYMBOL}</div><div className="tip-n">Granted {fmt(e.date)} · Vests {vestingText(e.grant.type)}</div></div>
              : <div key={j} className="tip-t">{e.label}</div>)}
            <div className="tip-r"><span>Vested to Date</span><b>{units(steps.filter((s) => s.date <= a.date).at(-1)?.vested ?? 0)}</b></div>
          </>}
        </div>
      ) : null}
      </div>
      <div className="legend-rows">
      <div className="legend-row">
        <span><i className="sw dash" />Granted</span><span><i className="sw solid" />Vested</span><span><i className="sw unv" />Unvested</span>
      </div>
      <div className="legend-row">
        {Object.entries(MARK_LABEL).map(([k, l]) => <span key={k}><i className="dotk" style={{ background: MARK_COLOR[k] }} />{l}</span>)}
        <span><i className="dotk vest" />Vest</span><span><i className="dotk vest fut" />Upcoming Vest</span>
      </div>
      </div>
    </div>
  );
}
