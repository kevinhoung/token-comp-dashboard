"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTables } from "@/lib/data";
import { canSeeGuide, canView } from "@/lib/model/access";
import { cookieOptions, PERSONA_COOKIE } from "@/lib/persona";
import { validTarget } from "@/lib/switch";

// Plain sample-persona switcher: no sign-in, only the fictional profiles in lib/model/personas.ts.
export async function switchPersona(form: FormData) {
  if (process.env.DEMO_PERSONAS === "off") redirect("/");
  const to = String(form.get("to") ?? "");
  if (!validTarget(to)) redirect("/");
  const { tables } = await getTables();
  if (!tables.employees.some((e) => e.employee_id === to)) redirect("/");
  const home = tables.employees.some((e) => e.manager_id === to) ? "/team" : `/e/${to}`;
  const path = String(form.get("path") ?? "");
  const match = /^\/e\/([^/]+)(?:\/(fiat|token|guide))?$/.exec(path);
  let destination = home;
  if (match) {
    const tab = match[2] ?? "";
    // Preserve the viewed employee only for a manager's guide; ordinary tabs follow the new person.
    const target = tab === "guide" ? match[1] : to;
    if (canView(to, target, tables.employees) && (tab !== "guide" || canSeeGuide(to, target, tables.employees))) destination = `/e/${target}${tab ? `/${tab}` : ""}`;
  } else if (path === "/team" && home === "/team") destination = home;
  const query = new URLSearchParams();
  for (const key of ["ccy", "tour"]) { const value = form.get(key); if (typeof value === "string" && value) query.set(key, value); }
  (await cookies()).set(PERSONA_COOKIE, to, cookieOptions);
  redirect(destination + (query.size ? `?${query}` : ""));
}
