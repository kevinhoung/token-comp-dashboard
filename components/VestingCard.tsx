"use client";
// Token Vesting by Grant Type card. Same component and props on the Overview and the token page.
// The explanation is hidden behind "More Info"; the summary under the chart is computed from the data (lib/explain.ts).
import { useId, useState } from "react";
import type { VestPart } from "@/lib/model/derive";
import { VestBands } from "./VestBands";
import { AiSparkle } from "./AiSparkle";
import { CADENCE_RULE, RECALIBRATION_RULE } from "@/lib/explain";
import { PROMOTION_UPLIFT } from "@/lib/model/config";

import { InfoPopover } from "./InfoPopover";
import { TipBody } from "./TipBody";
import { TOKEN_SYMBOL } from "@/lib/token";
type Band = { year: number; forecast: boolean; by_type: Record<string, number>; parts?: VestPart[] };

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (s: string) => { const [y, m, dd] = s.split("-").map(Number); return `${M[m - 1]} ${dd}, ${y}`; };
const MAX_LISTED = 3; // list the calibrations behind the viewed person's grants only when the list is short

export function VestingCard({ bands, priceUsd, ccy, forecastYear, fcGrants, summary, calibrations = [] }: {
  bands: Band[]; priceUsd: number; ccy: string; forecastYear: number; fcGrants: string; summary: string;
  calibrations?: { effective_date: string; reference_price_usd: number }[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="card">
      <div className="ct">
        <div><h3>{TOKEN_SYMBOL} Vesting by Grant Type</h3><p className="q">Units vesting each year</p></div><span className="sp" />
        <button type="button" className="linkbtn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? "Less Info" : "More Info"}</button>
      </div>
      {open ? (
        <div className="more-info" id={id}>
          <b className="tt-h">By Grant Type</b><ul className="tt-ul"><li><b>Hire:</b> Vests <span className="tt-k">30/40/20/10</span> yearly on the team member's anniversary.</li><li><b>Bonus:</b> Level × Rating; vests 100% at <span className="tt-k">6 months</span>.</li><li><b>Refresher:</b> yearly; vests 100% at <span className="tt-k">12 months</span>. Rises with level.</li><li><b>Promotion:</b> Vests 100% at <span className="tt-k">12 months</span>.</li></ul>
          <b className="tt-h">{forecastYear} Forecast</b><p>{forecastYear}F {fcGrants ? `adds ${fcGrants}` : "has no projected cycle grants vesting this year"}. No merit raise or promotion assumed. Unvested {TOKEN_SYMBOL} is forfeited if you leave.</p>
          <p className="more-links"><InfoPopover label="When grants are made"><TipBody text={CADENCE_RULE} more /></InfoPopover> When grants are made · <InfoPopover label="When guideline amounts reset"><TipBody text={RECALIBRATION_RULE} more /></InfoPopover> When amounts reset</p>
        </div>
      ) : <div id={id} hidden />}
      <div className="only-d"><VestBands bands={bands} priceUsd={priceUsd} ccy={ccy} /></div>
      <div className="only-m"><VestBands bands={bands} priceUsd={priceUsd} ccy={ccy} compact /></div>
      {summary ? <p className="ai-sum"><AiSparkle /><span>{summary}</span></p> : null}
    </section>
  );
}
