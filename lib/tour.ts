// Switching identity is always a deliberate POST; navigating the tour is read-only.
import { TOKEN_SYMBOL } from "./token.ts";
export const TOUR: { title: string; href: string }[] = [
  { title: "Switch Person (Top-Right Menu)", href: "/e/e_maya" },
  { title: "Maya's Overview", href: "/e/e_maya" },
  { title: "Switch Currency", href: "/e/e_maya?ccy=EUR" },
  { title: `${TOKEN_SYMBOL} Timeline`, href: "/e/e_maya/token" },
  { title: "Grants and Agreements", href: "/e/e_maya/token#grants" },
  { title: "Fiat History", href: "/e/e_maya/fiat" },
  { title: "Switch to Theo (People Manager)", href: "/present/switch" },
  { title: "Manager 1:1 Guide", href: "/e/e_maya/guide" },
  { title: "Phone View", href: "/present/phone" },
];
export function tourHref(n: number): string {
  const s = TOUR[n - 1]; if (!s) return "/";
  const [base, hash] = s.href.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}tour=${n}${hash ? `#${hash}` : ""}`;
}
