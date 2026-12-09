// Zero-based axis ticks (0 up to max) in a nice 1/2/5 x 10^k step, about `target` steps; works for fractional token
// amounts (0, 0.5, 1, 1.5 BTC) and keeps tick values free of float dust. Used by the Token Timeline chart.
export function zeroTicks(max: number, target = 3): number[] {
  const raw = max / target, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p; const out: number[] = [];
  for (let i = 0; i * step <= max; i++) out.push(Math.round(i * step * 1e8) / 1e8);
  return out;
}

// Nice-number axis for a zoomed (not zero-based) y-axis: pads the data band, then snaps to round 1/2/5 x 10^k steps.
// Example: 156,000 to 200,000 -> 140,000 to 210,000 in 10,000 steps.
export function niceAxis(lo: number, hi: number, target = 4, padShare = 0.15): { min: number; max: number; step: number; ticks: number[] } {
  let range = hi - lo;
  if (!(range > 0)) range = Math.abs(hi) * 0.1 || 1; // flat line: show a band around it
  const pad = range * padShare;
  const a = Math.max(0, lo - pad), b = hi + pad;
  const raw = (b - a) / target, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
  const min = Math.floor(a / step) * step, max = Math.ceil(b / step) * step;
  const ticks: number[] = [];
  for (let i = 0; min + i * step <= max + step / 1e6; i++) ticks.push(Math.round((min + i * step) * 1e6) / 1e6);
  return { min, max, step, ticks };
}
