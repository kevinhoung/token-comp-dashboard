import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTables } from "./data";
import { DEFAULT_PERSONA, PERSONA_COOKIE, readPersona } from "./persona";
import { canSeeGuide, canView } from "./model/access";
import { deriveEmployee } from "./model/derive";
import { CURRENCIES, type Currency } from "./model/config";

// The viewer is the selected sample persona (cookie), else the default one. There is no sign-in.
export async function getViewer() {
  const id = readPersona((await cookies()).get(PERSONA_COOKIE)?.value);
  const { tables, source, price, asOf } = await getTables();
  const viewer = tables.employees.find((e) => e.employee_id === id) ?? tables.employees.find((e) => e.employee_id === DEFAULT_PERSONA) ?? tables.employees[0];
  return { viewer, tables, source, price, asOf };
}
export const requireViewer = getViewer;
// Loads an employee page model, or 404 if the persona may not see it.
export async function loadEmployee(id: string, opts: { guide?: boolean } = {}) {
  const { viewer, tables, source, price, asOf } = await requireViewer();
  const ok = opts.guide ? canSeeGuide(viewer.employee_id, id, tables.employees) : canView(viewer.employee_id, id, tables.employees);
  if (!ok) notFound();
  return { viewer, model: deriveEmployee(tables, id, price, asOf), asOf, source, isManager: canSeeGuide(viewer.employee_id, id, tables.employees) };
}
export function pickCurrency(v: string | string[] | undefined, fallback: string): Currency {
  const c = (Array.isArray(v) ? v[0] : v)?.toUpperCase();
  return (CURRENCIES as readonly string[]).includes(c ?? "") ? (c as Currency) : (fallback as Currency);
}
