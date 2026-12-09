// Choose an even multiple of $10 so the midpoint and maximum ticks are round.
// A small strict margin makes each point lower than its label baseline + 14.
export function priceAxisMax(prices: (number | null)[], labelBaselines: number[], top: number, bottom: number): number {
  const height = bottom - top;
  let required = Math.max(0, ...prices.map(p => p ?? 0));
  prices.forEach((price, i) => {
    if (price == null || price <= 0) return;
    const room = bottom - labelBaselines[i] - 14;
    if (room > 0) required = Math.max(required, price * height / room);
  });
  return Math.max(20, (Math.floor(required / 20) + 1) * 20);
}
