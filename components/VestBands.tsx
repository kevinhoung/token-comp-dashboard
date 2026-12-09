"use client";
// Token vesting by year, stacked by grant type. Forecast years (after the as-of year) are outlined;
// they include projected cycle grants (bonus at target each cycle, the annual refresher by rule) and assume continued service.
// Only the four grant types in TYPE_ORDER render; anything else is ignored.
// Hover, focus or tap a segment for the grants behind it (pinned on click, Esc closes).
import { GRANT_SHORT, compactUnits, showUsd, units } from "@/lib/format";
import { sumUnits } from "@/lib/model/config";
import { fmtDate } from "@/lib/model/dates";
import type { VestPart } from "@/lib/model/derive";
import { useTip } from "./useTip";
import { EVENT_COLOR } from "@/lib/colors";
import { TOKEN_SYMBOL } from "@/lib/token";

export const TYPE_ORDER = ["new_hire", "promotion", "bonus", "refresh"] as const;
export const TYPE_COLOR = EVENT_COLOR; // shared map (lib/colors.ts)
const CAP = 5;

type Band = { year: number; forecast: boolean; by_type: Record<string, number>; parts?: VestPart[] };

export function VestBands({ bands, compact = false, priceUsd, ccy = "USD" }: { bands: Band[]; compact?: boolean; priceUsd?: number; ccy?: string }) {
  const tip = useTip();
  const tot = (b: Band) => sumUnits(TYPE_ORDER.map((t) => b.by_type[t] ?? 0));
  const max = Math.max(1, ...bands.map(tot)) * 1.12;
  const W = compact ? 340 : 640, H = compact ? 200 : 240, L = 8, R = 8, T = 26, B = 28;
  const bw = Math.min(compact ? 34 : 58, ((W - L - R) / bands.length) * 0.56);
  const X = (i: number) => L + ((W - L - R) / bands.length) * (i + 0.5);
  const Y = (v: number) => T + (H - T - B) * (1 - v / max);
  // One entry per drawn segment, so the tooltip index maps to a band and a grant type.
  const segs = bands.flatMap((b, i) => TYPE_ORDER.filter((t) => (b.by_type[t] ?? 0) > 0).map((t) => ({ i, b, t })));
  const a = tip.active !== null ? segs[tip.active] : null;
  const parts = a ? (a.b.parts ?? []).filter((p) => p.grant_type === a.t) : [];
  return (
    <div className="lc" ref={tip.box}>
      <div className="lc-plot">
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img"
          aria-label={`${TOKEN_SYMBOL} Vesting by Year and Grant Type: ${bands.map((b) => `${b.year}${b.forecast ? " Forecast" : ""} ${units(tot(b))} ${TOKEN_SYMBOL}`).join(", ")}`}>
          <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke="#E6E9EF" />
          {bands.map((b, i) => {
            let acc = 0; const x = X(i) - bw / 2;
            return (
              <g key={b.year}>
                {TYPE_ORDER.map((t) => {
                  const v = b.by_type[t] ?? 0; if (!v) return null;
                  const y0 = Y(acc), y1 = Y(acc + v); acc += v;
                  const k = segs.findIndex((s) => s.i === i && s.t === t);
                  return (
                    <rect key={t} x={x} y={y1} width={bw} height={Math.max(0, y0 - y1 - 1.5)} rx="2.5" fill={TYPE_COLOR[t]} fillOpacity={b.forecast ? 0.35 : 1}
                      stroke={k === tip.active ? "#0E1119" : b.forecast ? TYPE_COLOR[t] : "none"} strokeWidth={k === tip.active ? 1.5 : 1} strokeDasharray={b.forecast && k !== tip.active ? "4 3" : undefined}
                      className="hit" tabIndex={0} role="button" aria-pressed={tip.pinned === k}
                      aria-label={`${b.year}${b.forecast ? " Forecast" : ""}: ${GRANT_SHORT[t]} ${units(v)} ${TOKEN_SYMBOL}`}
                      onPointerEnter={() => tip.setHover(k)} onPointerLeave={() => tip.setHover(null)} onFocus={() => tip.setHover(k)} onBlur={() => tip.setHover(null)}
                      onClick={() => tip.toggle(k)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tip.toggle(k); } }} />
                  );
                })}
                <text x={X(i)} y={Y(tot(b)) - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="#0E1119">{compact ? compactUnits(tot(b)) : units(tot(b))}</text>
                <text x={X(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="#5A6170">{b.year}{b.forecast ? "F" : ""}</text>
              </g>
            );
          })}
        </svg>
        {a ? (
          <div className={`tip${tip.pinned !== null ? " pinned" : ""}`} role={tip.pinned !== null ? "dialog" : "tooltip"} aria-label={tip.pinned !== null ? "Vesting Details" : undefined}
            style={{ left: `clamp(120px, ${(X(a.i) / W) * 100}%, calc(100% - 120px))` }}>
            {tip.pinned !== null ? <button type="button" className="tip-x" aria-label="Close Details" onClick={() => tip.setPinned(null)}>×</button> : null}
            <div className="tip-d">{a.b.year}{a.b.forecast ? " Forecast" : ""}</div>
            <div className="tip-t">{GRANT_SHORT[a.t]} · {units(a.b.by_type[a.t])} {TOKEN_SYMBOL}</div>
            {parts.slice(0, CAP).map((p, j) => (
              <div key={j} className="tip-g">
                <div className="tip-r"><span>{GRANT_SHORT[p.grant_type]} Grant · {fmtDate(p.grant_date)}{p.projected ? " (Projected)" : ""}</span><b>{units(p.units)}</b></div>
                <div className="tip-s">Vests {p.vest_dates.map(fmtDate).join(", ")}{priceUsd ? ` · ${showUsd(p.units * priceUsd, ccy)} at Present ${TOKEN_SYMBOL} Price` : ""}</div>
              </div>
            ))}
            {parts.length > CAP ? <div className="tip-s">and {parts.length - CAP} more</div> : null}
          </div>
        ) : null}
      </div>
      <div className="legend-row">
        {TYPE_ORDER.map((t) => <span key={t}><i className="sw" style={{ background: TYPE_COLOR[t] }} />{GRANT_SHORT[t]}</span>)}
        <span><i className="sw fc" />Forecast (F)</span>
      </div>
    </div>
  );
}
