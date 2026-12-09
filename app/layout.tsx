import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Splash } from "@/components/Splash";
import { BASE_PATH } from "@/lib/base-path";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Token Compensation Dashboard · Fictional sample data", template: "%s · Token Compensation Dashboard (sample)" },
  description: "Salary and token grants year over year, on fictional sample data.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Before first paint on a full page load: the first landing on / in this tab arms the start-up screen; while it is
  // armed, hide the page until the Splash component takes over (it clears the flag), so the destination never flashes first.
  // The pathname includes the base path ("/tokendash", "/tokendash/present/..."), so strip it first (same as stripBase).
  const pre = `try{var b=${JSON.stringify(BASE_PATH)},p=location.pathname;if(p===b||p.indexOf(b+"/")===0)p=p.slice(b.length)||"/";if(p==="/"&&sessionStorage.getItem("cv_splash")===null)sessionStorage.setItem("cv_splash","pending");if(sessionStorage.getItem("cv_splash")==="pending"&&!p.startsWith("/present")&&!/[?&]tour=/.test(location.search)&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute("data-splash","1")}catch(e){}`;
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: pre }} /></head>
      <body>{children}<Suspense fallback={null}><Splash /></Suspense></body>
    </html>
  );
}
