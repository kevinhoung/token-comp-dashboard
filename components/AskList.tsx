"use client";
import { PROMOTION_UPLIFT } from "@/lib/model/config";
import { useState } from "react";
import { TOKEN_SYMBOL } from "@/lib/token";

const Chip = ({ children }: { children: React.ReactNode }) => <span className="ask-chip">{children}</span>;
const grants = [
  { name: "Hire", when: "At hire", size: `Set ${TOKEN_SYMBOL} for level`, vesting: "30/40/20/10 over 4 years (1-year cliff)" },
  { name: "Bonus", when: "May 1 / Nov 1 reviews, from 6 months after hire", size: <>Level amount × rating (0–<Chip>1.5x</Chip>)</>, vesting: <>100% at <Chip>6 months</Chip></> },
  { name: "Refresher", when: <>Yearly, first at the first cycle at least <Chip>12 months</Chip> after hire</>, size: <>Level guideline; base does not drop; resets after downlevel. After promotion, uses the new level guideline</>, vesting: <>100% at <Chip>12 months</Chip></> },
  { name: "Promotion", when: <>On promotion date; replaces Refresher due within <Chip>12 months</Chip>; next Refresher 12 months later</>, size: <><Chip>{PROMOTION_UPLIFT}×</Chip> the replaced Refresher at the new level, rounded up to 10 {TOKEN_SYMBOL}</>, vesting: <>100% at <Chip>12 months</Chip></> },
];
const questions = [
  { q: "Why did my total change when my pay did not?", lead: `${TOKEN_SYMBOL}'s value can move your total.`, bullets: ["Each vested tranche counts in the year it vests.", `Distributed ${TOKEN_SYMBOL} is valued at its distribution-date close; the rest and forecasts use the Average ${TOKEN_SYMBOL} Price (TTM).`] },
  { q: `When do I receive vested ${TOKEN_SYMBOL}?`, lead: `Vested ${TOKEN_SYMBOL} pays out quarterly.`, bullets: ["Payouts land on the first quarter-end at least 1 month after vesting.", "For example, a Nov 1 vest pays out Dec 31."] },
  { q: "How is my Bonus grant set?", lead: "Your level and rating set your Bonus.", bullets: [<>Set {TOKEN_SYMBOL} for your level × rating: 0 for Does Not Meet (no grant) up to <Chip>1.5x</Chip> for Greatly Exceeds.</>, <>May be granted at May 1 / Nov 1 reviews, from 6 months after hire; vests at <Chip>6 months</Chip>.</>, "It is always smaller than the Refresher."] },
  { q: "When are grants made and how are they sized?", lead: "Each grant type has its own schedule and size.", bullets: [`Grant sizes are set in ${TOKEN_SYMBOL}.`, "Vesting depends on the grant type."], table: true },
  { q: "Why might my grant size change?", lead: `Guidelines can reset when ${TOKEN_SYMBOL}'s price moves substantially.`, bullets: [`Checked at each May 1 / Nov 1 review: the prior 6-month average ${TOKEN_SYMBOL} price vs. the last reference price.`, <>A move of more than <Chip>50%</Chip> up or down resets guidelines for all new grants.</>, "Existing grants never change."] },
  { q: `What happens to unvested ${TOKEN_SYMBOL} if I leave?`, lead: `Unvested ${TOKEN_SYMBOL} is forfeited when you leave the company.`, bullets: ["Unvested amounts and forecasts assume continued service."] },
];
export function AskList() {
  const [open, setOpen] = useState<number | null>(0);
  return <div className="ask-list">{questions.map((item, i) => <div className="ask-item" key={item.q}>
    <button type="button" aria-expanded={open === i} aria-controls={`ask-answer-${i}`} onClick={() => setOpen(open === i ? null : i)}>{item.q}<span aria-hidden="true">{open === i ? "−" : "+"}</span></button>
    <div id={`ask-answer-${i}`} role="region" aria-label={item.q} hidden={open !== i} className="ask-answer"><strong>{item.lead}</strong><ul>{item.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
      {item.table ? <div className="ask-grants" role="table" aria-label="Grant schedules"><div className="ask-grant-head" role="row"><span role="columnheader">Grant</span><span role="columnheader">When</span><span role="columnheader">Size</span><span role="columnheader">Vesting</span></div>{grants.map(g => <div className="ask-grant" role="row" key={g.name}><strong role="rowheader">{g.name}</strong><div role="cell"><span className="ask-lbl">When</span>{g.when}</div><div role="cell"><span className="ask-lbl">Size</span>{g.size}</div><div role="cell"><span className="ask-lbl">Vesting</span>{g.vesting}</div></div>)}</div> : null}
    </div>
  </div>)}</div>;
}
