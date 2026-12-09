"use client";
// Fiat Earned by Calendar Year: one bar per year (to date solid, projected dashed, forecast outlined).
// Hover, focus or tap a row for the to-date vs projected split.
import type { YearRow } from "@/lib/model/derive";
import { show, yearLabel } from "@/lib/format";
import { useTip } from "./useTip";

export function FiatYears({ years, pay, ccy }: { years: YearRow[]; pay: string; ccy: string }) {
  const tip = useTip();
  const S = (v: number) => show(v, pay, ccy);
  const max = Math.max(1, ...years.map((y) => y.fiat));
  const a = tip.active !== null ? years[tip.active] : null;
  return (
    <div className="lc" ref={tip.box}>
      <div className="lc-plot"><div className="rowlist fiat-years">
        {years.map((y, i) => {
          const td = y.current ? y.fiat_to_date : y.forecast ? 0 : y.fiat;
          return (
            <div key={y.year} className="hit" tabIndex={0} role="button" aria-pressed={tip.pinned === i} aria-label={`${yearLabel(y)}: ${S(y.fiat)}`}
              onPointerEnter={() => tip.setHover(i)} onPointerLeave={() => tip.setHover(null)} onFocus={() => tip.setHover(i)} onBlur={() => tip.setHover(null)}
              onClick={() => tip.toggle(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tip.toggle(i); } }}>
              <span>{yearLabel(y)}{y.partial ? " *" : ""}</span>
              <span>
                <span className={`fbar${y.forecast ? " fc" : y.current ? " pj" : ""}`} style={{ width: `${(y.fiat / max) * 100}%` }} aria-hidden>
                  <i className="fbar-d" style={{ width: y.fiat ? `${(td / y.fiat) * 100}%` : 0 }} />
                </span>
                {y.current ? <span className="mut small">{S(y.fiat_to_date)} to date + {S(y.fiat_projected)} <span className="pj-tag">Projected</span></span> : null}
              </span>
              <b>{S(y.fiat)}</b>
            </div>
          );
        })}
        </div>
        {a ? (
          <div className={`tip${tip.pinned !== null ? " pinned" : ""}`} role={tip.pinned !== null ? "dialog" : "tooltip"} aria-label={tip.pinned !== null ? "Year Details" : undefined}
            style={{ left: "50%", top: `${((tip.active! + 1) / years.length) * 100}%` }}>
            {tip.pinned !== null ? <button type="button" className="tip-x" aria-label="Close Details" onClick={() => tip.setPinned(null)}>×</button> : null}
            <div className="tip-d">{yearLabel(a)}{a.partial ? " (Partial Year)" : ""}</div>
            <div className="tip-t">Fiat Earned {S(a.fiat)}</div>
            {a.forecast ? <div className="tip-r"><span>Forecast at Current Rate</span><b>{S(a.fiat)}</b></div>
              : a.current ? <><div className="tip-r"><span>To Date</span><b>{S(a.fiat_to_date)}</b></div><div className="tip-r"><span>Projected</span><b>{S(a.fiat_projected)}</b></div></>
              : <div className="tip-r"><span>Earned</span><b>{S(a.fiat)}</b></div>}
          </div>
        ) : null}
      </div>
    </div>
  );
}
