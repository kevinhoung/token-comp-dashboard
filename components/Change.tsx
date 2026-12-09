// Change pill (neutral = forecast, keeps the arrow and sign but not the colour): arrow + sign, green up, neutral flat, red down. dk = on the dark hero.
export function Change({ text, dir, dk = false, neutral = false }: { text: string; dir: number; dk?: boolean; neutral?: boolean }) {
  const cls = neutral || dir === 0 ? "neu" : dir > 0 ? "good" : "bad";
  return <span className={`pill ${cls}${dk ? " dk" : ""}`}><span aria-hidden>{dir > 0 ? "▲" : dir < 0 ? "▼" : "■"}</span>{text}</span>;
}
