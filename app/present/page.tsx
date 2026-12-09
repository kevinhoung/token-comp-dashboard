import Link from "next/link";
import type { Metadata } from "next";
import { TOUR, tourHref } from "@/lib/tour";
export const metadata: Metadata = { title: "Presenter Mode" };

export default function Present() {
  return (
    <div className="main" style={{ margin: "0 auto", paddingTop: 40, maxWidth: 760 }}>
      <span className="tag" style={{ alignSelf: "flex-start" }}><i />Fictional sample data</span>
      <div><h1>Presenter Mode</h1><p className="sub">A guided walk-through of the Token Compensation Dashboard with fictional people.</p></div>
      <section className="card">
        <div className="steps">{TOUR.map((s, i) => (
          <div className="step" key={s.title}><span className="n">{i + 1}</span><div className="chips" style={{ justifyContent: "space-between" }}><b style={{ margin: 0 }}>{s.title}</b><Link prefetch={false} className="linkbtn" href={tourHref(i + 1)}>Jump →</Link></div></div>
        ))}</div>
      </section>
      <div className="chips"><Link prefetch={false} className="btn acc" href={tourHref(1)}>Start · Step 1</Link><span className="mut small">Use ← and → to move between steps, Esc to leave presenter mode.</span></div>
    </div>
  );
}
