"use client";
import { useId } from "react";
import { show, pct } from "@/lib/format";
import { Change } from "./Change";
import { useTip } from "./useTip";
import { convert } from "@/lib/model/derive";
import { money } from "@/lib/format";
import { niceAxis } from "@/lib/ticks";
import { EVENT_COLOR } from "@/lib/colors";

type FiatStep = { date: string; kind: "hire" | "merit" | "promotion" | "downlevel"; from: number | null; to: number; pct: number | null; title: string; level: string };
const day = (s: string) => Date.parse(`${s}T00:00:00Z`);
const labels = { hire: "Hire", merit: "Merit", promotion: "Promotion", downlevel: "Downlevel" };
const colors = EVENT_COLOR; // shared map (lib/colors.ts)
const date = (s: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" }).format(day(s));
export function FiatChart({ steps, today, end, ccy, display, phone = false }: { steps: FiatStep[]; today: string; end: string; ccy: string; display: string; phone?: boolean }) {
  const tip = useTip();
  const id = useId().replace(/:/g, "");
  if (!steps.length) return null;
  const sorted = [...steps].sort((a, b) => a.date.localeCompare(b.date));
  const W = phone ? 320 : 1180, H = phone ? 250 : 340, L = phone ? 64 : 90, R = 20, T = 30, B = 40;
  const start = day(sorted[0].date), finish = Math.max(day(end), start + 86400000);
  const X = (d: string) => L + (Math.max(start, Math.min(finish, day(d))) - start) / (finish - start) * (W - L - R);
  // y-axis zoomed to the salary band, in the display currency, with round ticks (lib/ticks.ts).
  const shown = sorted.map((s) => convert(s.to, ccy, display));
  const ax = niceAxis(Math.min(...shown), Math.max(...shown));
  const Y = (n: number) => T + (1 - (convert(n, ccy, display) - ax.min) / (ax.max - ax.min)) * (H - T - B);
  const visible = sorted.filter((s) => day(s.date) <= finish);
  let path = `M${X(visible[0].date)},${Y(visible[0].to)}`;
  for (let i = 1; i < visible.length; i++) path += ` H${X(visible[i].date)} V${Y(visible[i].to)}`;
  path += ` H${W - R}`;
  const xToday = X(today), active = tip.active === null ? null : visible[tip.active];
  const years = []; for (let y = Number(sorted[0].date.slice(0, 4)); y <= Number(end.slice(0, 4)); y++) years.push(y);
  return <div className="lc fiat-chart" ref={tip.box}><div className="lc-plot"><svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Annual Fiat salary over time">
    {ax.ticks.map((v) => { const y = T + (1 - (v - ax.min) / (ax.max - ax.min)) * (H - T - B); return <g key={v}><line x1={L} x2={W-R} y1={y} y2={y} stroke="#E6E9EF"/><text x={L-8} y={y+4} textAnchor="end" fontSize="11" fill="#5A6170">{money(v, display)}</text></g>; })}
    <defs><clipPath id={`fiat-past-${id}`}><rect x="0" y="0" width={xToday} height={H}/></clipPath><clipPath id={`fiat-future-${id}`}><rect x={xToday} y="0" width={W-xToday} height={H}/></clipPath></defs>
    <path d={path} fill="none" stroke="#0847F7" strokeWidth="2" clipPath={`url(#fiat-past-${id})`}/><path d={path} fill="none" stroke="#0847F7" strokeWidth="2" strokeDasharray="5 4" clipPath={`url(#fiat-future-${id})`}/>
    <line x1={xToday} x2={xToday} y1={T} y2={H-B} stroke="#0B1020"/><text x={xToday} y={T-9} textAnchor="middle" fontSize="12">Today</text>
    {years.map((y) => { const x = X(`${y}-01-01`); return day(`${y}-01-01`) >= start && x < W-R ? <text key={y} x={x} y={H-12} textAnchor="middle" fontSize="12" fill="#5A6170">{y}</text> : null; })}
    {visible.map((s, i) => <g key={`${s.date}-${i}`} role="button" tabIndex={0} aria-label={`${date(s.date)}: ${labels[s.kind]}, ${show(s.to, ccy, display)}`} aria-pressed={tip.pinned === i} onFocus={() => tip.setHover(i)} onBlur={() => tip.setHover(null)} onPointerEnter={() => tip.setHover(i)} onPointerLeave={() => tip.setHover(null)} onClick={() => tip.toggle(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tip.toggle(i); } }}><circle cx={X(s.date)} cy={Y(s.to)} r="10" fill="transparent"/><circle cx={X(s.date)} cy={Y(s.to)} r="5" fill={colors[s.kind]} stroke="white" strokeWidth="2"/></g>)}
  </svg>{active && <div className={`tip${tip.pinned !== null ? " pinned" : ""}`} role={tip.pinned !== null ? "dialog" : "tooltip"} aria-label={tip.pinned !== null ? "Event Details" : undefined} style={{left: `clamp(120px, ${X(active.date)/W*100}%, calc(100% - 120px))`}}>{tip.pinned !== null && <button type="button" className="tip-x" aria-label="Close Details" onClick={() => tip.setPinned(null)}>×</button>}<div className="tip-d">{date(active.date)}</div><div className="tip-t">{labels[active.kind]} · {active.title} · {active.level}</div><div>{active.from === null ? "—" : show(active.from, ccy, display)} → {show(active.to, ccy, display)}</div>{active.pct !== null && <Change text={pct(active.pct)} dir={active.pct}/>}</div>}</div><div className="legend-row">{Object.entries(labels).map(([kind, label]) => <span key={kind}><i className="dotk" style={{background: colors[kind]}}/>{label}</span>)}</div></div>;
}
