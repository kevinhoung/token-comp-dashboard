import type { TipText } from "@/lib/explain";
export function TipBody({ text, more = false }: { text: TipText; more?: boolean }) {
  return <><strong className="tt-h">{text.title}</strong><span>{text.lead}</span>{text.bullets?.length ? <ul className="tt-ul">{text.bullets.map((b) => <li key={b}>{b}</li>)}</ul> : null}{more && text.more?.length ? <details className="pop-more"><summary>More ▸</summary>{text.more.map((line) => <p key={line}>{line}</p>)}</details> : null}</>;
}
