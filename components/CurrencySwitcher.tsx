"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const CCY = ["USD", "EUR", "GBP", "CAD"] as const;
export function CurrencySwitcher({ current, pay, rates, rateDate, source }: { current: string; pay: string; rates: Record<string, number>; rateDate: string; source: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname(), sp = useSearchParams();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, []);
  const href = (c: string) => { const q = new URLSearchParams(sp.toString()); q.set("ccy", c); return `${path}?${q.toString()}`; };
  return (
    <div className="ccy" ref={ref}>
      <button type="button" className="chip chip-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)} data-tour="currency">
        <span className="chip-k">Currency</span> {current} <span aria-hidden>▾</span>
      </button>
      {/* On phones (CSS @media) the menu becomes a bottom sheet: backdrop + grab handle + heading. */}
      {open ? <div className="menu-backdrop" aria-hidden onClick={() => setOpen(false)} /> : null}
      {open ? (
        <div className="menu" role="listbox" aria-label="Display currency">
          <div className="menu-head" aria-hidden>Display currency</div>
          {CCY.map((c) => (
            <Link key={c} role="option" aria-selected={c === current} href={href(c)} className={`menu-item${c === current ? " on" : ""}`} onClick={() => setOpen(false)}>
              <span className="dot" aria-hidden />{c}{c === pay ? <span className="mut"> · paid in</span> : null}
              <span className="mut rate">{c === "USD" ? "1.0000" : rates[c].toFixed(4)}</span>
            </Link>
          ))}
          <div className="menu-foot">1 USD = rate · {source} · {rateDate}</div>
        </div>
      ) : null}
    </div>
  );
}
