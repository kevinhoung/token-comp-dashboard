// Token Timeline card. Same component and props on the Overview and the token page.
import type { TimelineEvent } from "@/lib/model/derive";
import { LifecycleChart } from "./LifecycleChart";
import { TOKEN_SYMBOL } from "@/lib/token";

export function LifecycleCard({ steps, events, asOf, priceUsd, ccy, id, action }: {
  steps: { date: string; granted: number; vested: number }[]; events: TimelineEvent[]; asOf: string; priceUsd: number; ccy: string; id: string; action?: React.ReactNode;
}) {
  return (
    <section className="card" aria-label={`${TOKEN_SYMBOL} Timeline`}>
      <div className="ct"><div><h3>{TOKEN_SYMBOL} Timeline</h3><p className="q">Granted, vested and unvested since hire · hover or tab to a marker for details</p></div>{action ? <><span className="sp" />{action}</> : null}</div>
      <div className="only-d"><LifecycleChart steps={steps} events={events} asOf={asOf} priceUsd={priceUsd} ccy={ccy} id={id} /></div>
      <div className="only-m"><LifecycleChart steps={steps} events={events} asOf={asOf} priceUsd={priceUsd} ccy={ccy} phone id={`${id}-m`} /></div>
    </section>
  );
}
