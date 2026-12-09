import Link from "next/link";
import { yearLabel } from "@/lib/format";
// Calendar-year selector (current year, next-year forecast); keeps the other query params (currency, tour).
export function YearSelector({ years, selected, base, query, dark = false }: { years: { year: number; forecast: boolean }[]; selected: number; base: string; query: Record<string, string | undefined>; dark?: boolean }) {
  const href = (y: number) => { const q = new URLSearchParams(Object.entries({ ...query, year: String(y) }).filter(([, v]) => v) as [string, string][]); return `${base}?${q}`; };
  return (
    <nav className={`seg${dark ? " dk" : ""}`} aria-label="Year">
      {years.map((y) => <Link key={y.year} href={href(y.year)} className={y.year === selected ? "on" : ""} aria-current={y.year === selected ? "true" : undefined}>{yearLabel(y)}</Link>)}
    </nav>
  );
}
