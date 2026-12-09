// Date helpers on ISO "YYYY-MM-DD" strings. No Date() timezone surprises.
export const ymd = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const parts = (s: string) => s.split("-").map(Number) as [number, number, number];
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// Add months; if the day does not exist in the target month, use that month's last day.
export function addMonths(s: string, n: number): string {
  const [y, m, d] = parts(s);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  return ymd(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}
export const addYears = (s: string, n: number) => addMonths(s, 12 * n);
export const yearOf = (s: string) => parts(s)[0];
export const daysInYear = (y: number) => (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86_400_000;
export function addDays(s: string, n: number): string {
  const [y, m, d] = parts(s);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Today's date in Pacific Time as "YYYY-MM-DD".
export const todayPT = (now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(s: string): string {
  const [y, m, d] = parts(s);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
export function fmtMonth(s: string): string {
  const [y, m] = parts(s);
  return `${MONTHS[m - 1]} ${y}`;
}
// Days since 1970 for chart x positions.
export const dayNum = (s: string) => {
  const [y, m, d] = parts(s);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
