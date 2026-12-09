// Sample persona switcher (no sign-in). The cookie holds the selected employee_id; any value that is not a sample
// persona falls back to the default. It only picks which fictional profile to view, so it is not signed.
import { PERSONAS } from "./model/personas";

export const DEFAULT_PERSONA = "e_maya";
export const PERSONA_COOKIE = "demo_persona";

export function readPersona(cookie: string | undefined): string {
  return cookie && PERSONAS.some((p) => p.id === cookie) ? cookie : DEFAULT_PERSONA;
}
export const cookieOptions = {
  httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 8,
  secure: process.env.NODE_ENV === "production",
};
