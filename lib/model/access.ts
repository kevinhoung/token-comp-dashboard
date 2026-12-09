// Who can see what. Mirrors the BigQuery row access policies in sql/row_access.sql.
import type { Employee } from "./types.ts";

// An employee sees their own page; a People Manager also sees their direct reports.
export function canView(viewerId: string, targetId: string, employees: Employee[]): boolean {
  if (viewerId === targetId) return true;
  const t = employees.find((e) => e.employee_id === targetId);
  return !!t && t.manager_id === viewerId;
}
// The 1:1 guide is only for the employee's People Manager.
export function canSeeGuide(viewerId: string, targetId: string, employees: Employee[]): boolean {
  const t = employees.find((e) => e.employee_id === targetId);
  return !!t && t.manager_id === viewerId;
}
export const visibleIds = (viewerId: string, employees: Employee[]) =>
  employees.filter((e) => canView(viewerId, e.employee_id, employees)).map((e) => e.employee_id);
