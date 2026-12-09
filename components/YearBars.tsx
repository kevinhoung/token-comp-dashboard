"use client";
// Zero-based stacked bars per calendar year: Fiat + token vested, with a price line of the Avg Token Price at Distributions
// (quarter-end closes) when `dist` is given. Same basis as the bars: distributed token is valued at its distribution-date close.
// Fiat: the to-date part is solid and the projected rest of the year is lighter with a dashed edge.
// token: the distributed (actual) part is solid; the estimate at the Average Token Price (TTM) is lighter with a dashed edge.
// Forecast years are drawn as outlines with a dashed edge. Hover, focus or tap a year for its numbers.
// `legend` renders below the chart, centered on the bars' plot area (not the whole card).
import type { YearRow } from "@/lib/model/derive";
import { convert } from "@/lib/model/derive";
import { money, price, units } from "@/lib/format";
import { useTip } from "./useTip";
import { priceAxisMax } from "../lib/year-bars-geometry";
import type { DistributionAverage } from "@/lib/model/prices";
import { TOKEN_SYMBOL } from "@/lib/token";

export function YearBars({ years, pay, ccy, selected, dark = false, compact = false, legend, dist }: {
  years: YearRow[]; pay: string; ccy: string; selected?: number; dark?: boolean; compact?: boolean; legend?: React.ReactNode; dist?: (DistributionAverage | null)[];
}) {
  const prices = dist?.map((d) => d?.price_usd ?? null);
  const tip = useTip();
  const W = compact ? 340 : 720, H = compact ? 200 : 280, L = compact ? 8 : 64, R = prices ? (compact ? 38 : 50) : 12, T = 34, B = 30;
  const rows = years.map((y) => {
    const s = convert(y.fiat, pay, ccy), l = convert(y.token_value, pay, ccy);
    // to-date parts (whole bar for past years, nothing for forecast years)
    const sd = y.current ? convert(y.fiat_to_date, pay, ccy) : y.forecast ? 0 : s;
    const ld = y.token_value_estimate ? convert(y.token_value_actual, pay, ccy) : l; // solid = distributed at distribution-date closes
    const td = convert(y.fiat_to_date + y.token_value_to_date, pay, ccy);
    return { ...y, s, l, sd, ld, td };
  });
  const max = Math.max(...rows.map((r) => r.s + r.l)) * 1.1;
  const step = niceStep(max);
  const Y = (v: number) => T + (H - T - B) * (1 - v / max);
  const colW = (W - L - R) / rows.length;
  const bw = Math.min(compact ? 40 : 72, colW * 0.5);
  const X = (i: number) => L + colW * (i + 0.5);
  const ink = dark ? "#FFFFFF" : "#0E1119", lab = dark ? "rgba(232,236,244,.8)" : "#5A6170", grid = dark ? "rgba(255,255,255,.08)" : "#E6E9EF";
  const salC = dark ? "#7D879C" : "#9AA3B5", tokenC = dark ? "#5B8CFF" : "#0847F7";
  const salP = dark ? "rgba(125,135,156,.28)" : "rgba(154,163,181,.25)", tokenP = dark ? "rgba(91,140,255,.18)" : "rgba(8,71,247,.10)";
  const ticks: number[] = []; for (let v = 0; v <= max; v += step) ticks.push(v);
  // One stacked segment from value a to value b.
  const seg = (k: string, x: number, a: number, b: number, fill: string, stroke: string | null, gap = 0) =>
    b - a > 0 ? <rect key={k} x={x} y={Y(b)} width={bw} height={Math.max(0, Y(a) - Y(b) - gap)} rx="3" fill={fill} stroke={stroke ?? "none"} strokeWidth="1.5" strokeDasharray={stroke ? "4 3" : undefined} /> : null;
  const priceMax = prices ? priceAxisMax(prices, rows.map(r => Y(r.s + r.l) - 10), T, H - B) : 0;
  const PY = (v: number) => T + (H - T - B) * (1 - v / priceMax);
  const a = tip.active !== null ? rows[tip.active] : null;
  const name = (r: (typeof rows)[number]) => `${r.year}${r.forecast ? " Forecast" : r.partial ? " (Partial Year)" : ""}`;
  return (
    <div className="lc" ref={tip.box}>
      <div className="lc-plot">
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Total by Year: ${rows.map((r) => `${r.year}${r.forecast ? " Forecast" : ""} ${money(r.s + r.l, ccy)}${r.current ? ` (${money(r.td, ccy)} to Date)` : ""}`).join(", ")}`}>
          {!compact && ticks.map((v) => (
            <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={grid} />
              <text x={L - 10} y={Y(v) + 4} textAnchor="end" fontSize="12" fill={lab}>{v === 0 ? "0" : `${money(v / 1000, ccy)}k`}</text></g>
          ))}
          {prices && [0, 0.5, 1].map(f => <text key={f} x={W - R + 5} y={PY(priceMax * f) + 4} fontSize={compact ? 9 : 11} fill={lab}>${Math.round(priceMax * f).toLocaleString("en-US")}</text>)}
          {rows.map((r, i) => {
            const x = X(i) - bw / 2, sel = r.year === selected;
            return (
              <g key={r.year} opacity={selected && !sel && tip.active !== i ? (dark && !r.forecast ? 0.8 : 0.55) : 1}>
                {seg("sd", x, 0, r.sd, salC, null)}
                {seg("sp", x, r.sd, r.s, r.forecast ? "transparent" : salP, salC)}
                {seg("ld", x, r.s, r.s + r.ld, tokenC, null, 2)}
                {seg("lp", x, r.s + r.ld, r.s + r.l, tokenP, tokenC, 2)}
                <text x={X(i)} y={H - 10} textAnchor="middle" fontSize="12" fontWeight={sel ? 700 : 400} fill={sel ? ink : lab}>{r.year}{r.forecast ? "F" : r.partial ? "*" : ""}</text>
                <rect x={L + colW * i} y={T - 20} width={colW} height={H - T - B + 20} fill="transparent" className="hit"
                  tabIndex={0} role="button" aria-pressed={tip.pinned === i} aria-label={`${name(r)}: ${money(r.s + r.l, ccy)}`}
                  onPointerEnter={() => tip.setHover(i)} onPointerLeave={() => tip.setHover(null)} onFocus={() => tip.setHover(i)} onBlur={() => tip.setHover(null)}
                  onClick={() => tip.toggle(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tip.toggle(i); } }} />
              </g>
            );
          })}
          <g pointerEvents="none">
          {prices && prices.map((p, i) => p !== null && i > 0 && prices[i - 1] !== null ? <line key={i} x1={X(i - 1)} y1={PY(prices[i - 1]!)} x2={X(i)} y2={PY(p)} stroke={lab} strokeWidth="1.5" strokeDasharray={rows[i].forecast ? "4 3" : undefined} /> : null)}
          {prices && prices.map((p, i) => p !== null ? <circle key={i} cx={X(i)} cy={PY(p)} r="3" fill={rows[i].forecast ? (dark ? "#0B1020" : "white") : lab} stroke={lab} strokeWidth="1.5" /> : null)}
          </g>
          <g pointerEvents="none">
            {rows.map((r, i) => {
              const yl = Y(r.s + r.l), sel = r.year === selected;
              return <g key={r.year} opacity={selected && !sel && tip.active !== i ? (dark && !r.forecast ? 0.8 : 0.55) : 1}>
                <text x={X(i)} y={yl - 10} textAnchor="middle" fontSize={compact ? 11 : 13} fontWeight="600" fill={ink} stroke={dark ? "#0B1020" : "#fff"} strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">{compact ? `${money((r.s + r.l) / 1000, ccy)}k` : money(r.s + r.l, ccy)}</text>
              </g>;
            })}
          </g>
        </svg>
        {a ? (
          <div className={`tip${tip.pinned !== null ? " pinned" : ""}`} role={tip.pinned !== null ? "dialog" : "tooltip"} aria-label={tip.pinned !== null ? "Year Details" : undefined}
            style={{ left: `clamp(120px, ${(X(tip.active!) / W) * 100}%, calc(100% - 120px))` }}>
            {tip.pinned !== null ? <button type="button" className="tip-x" aria-label="Close Details" onClick={() => tip.setPinned(null)}>×</button> : null}
            <div className="tip-d">{name(a)}</div>
            <div className="tip-t">Total {money(a.s + a.l, ccy)}{a.estimate ? " · Estimate" : ""}</div>
            <div className="tip-r"><span>Fiat</span><b>{money(a.s, ccy)}</b></div>
            {a.token_value_actual > 0 ? <div className="tip-r"><span>{TOKEN_SYMBOL} distributed</span><b>{money(a.ld, ccy)}</b></div> : null}
            {a.token_value_estimate > 0 ? <div className="tip-r"><span>{TOKEN_SYMBOL} estimate (TTM)</span><b>{money(convert(a.token_value_estimate, pay, ccy), ccy)}</b></div> : null}
            {dist?.[tip.active!] ? <div className="tip-r"><span>Avg {TOKEN_SYMBOL} Price on Distribution Dates{a.forecast ? " · last 4" : ""}</span><b>{price(dist[tip.active!]!.price_usd)}</b></div> : null}
            {dist?.[tip.active!] ? <div className="tip-s">{a.forecast ? `Line: last 4 Distribution Dates · ${TOKEN_SYMBOL} at Average ${TOKEN_SYMBOL} Price (TTM)` : "Line: average close on this year’s Distribution Dates so far"}</div> : null}
          </div>
        ) : null}
      </div>
      {legend ? <div className="plot-legend" style={{ paddingLeft: `${(L / W) * 100}%`, paddingRight: `${(R / W) * 100}%` }}>{legend}{prices ? <span style={{ color: lab, whiteSpace: "nowrap" }}> ─● Avg {TOKEN_SYMBOL} Price at Distributions</span> : null}</div> : null}
    </div>
  );
}
function niceStep(max: number) {
  const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}
