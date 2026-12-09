"use client";
// Start-up screen (fade version): plays once per tab session, on the first landing on the root page (/).
// The token mark centered on the light grey page; the sample-data tag and a Skip button are there from the
// first frame. About 2 s, then fades into the destination. Never waits on the network, never picks a persona.
// Skipped under prefers-reduced-motion and in presenter mode (/present or ?tour=). While it is up, the page
// underneath is inert and any click/tap/Esc is swallowed by the overlay, so a skip can't land on a control below.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TokenMark } from "./TokenMark";

const KEY = "cv_splash"; // "pending" (first landing on / in this tab) | "seen"
const HOLD_MS = 1500, FADE_MS = 500, SKIP_FADE_MS = 200;
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function read(): string | null { try { return sessionStorage.getItem(KEY); } catch { return null; } }
function write(v: string) { try { sessionStorage.setItem(KEY, v); } catch {} }

// Rendered by the root page: arms the splash on the first landing in this tab (the inline script in
// app/layout.tsx does the same before first paint), then replaces / with the persona's home page.
export function RootLanding({ to }: { to: string }) {
  const router = useRouter();
  useIsoLayoutEffect(() => { if (read() === null) write("pending"); }, []);
  useEffect(() => { router.replace(to); }, [router, to]);
  return null;
}

export function Splash() {
  const path = usePathname(), sp = useSearchParams();
  const [phase, setPhase] = useState<"off" | "in" | "out" | "skip">("off");
  const timers = useRef<number[]>([]);
  const skipBtn = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const madeInert = useRef<HTMLElement[]>([]);
  const pointerDown = useRef(false);

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
  // Only un-inert what this component made inert.
  const setInert = (on: boolean) => {
    if (!on) { madeInert.current.forEach((el) => el.removeAttribute("inert")); madeInert.current = []; return; }
    document.querySelectorAll<HTMLElement>("body > *").forEach((el) => {
      if (el === root.current || el.tagName === "SCRIPT" || el.hasAttribute("inert")) return;
      el.setAttribute("inert", ""); madeInert.current.push(el);
    });
  };
  const finish = useCallback(() => {
    // If a press is still held, keep the overlay until it is released so the release can't land below.
    if (pointerDown.current) {
      const ac = new AbortController();
      const done = () => { ac.abort(); pointerDown.current = false; window.setTimeout(finish, 0); };
      window.addEventListener("pointerup", done, { capture: true, signal: ac.signal });
      window.addEventListener("pointercancel", done, { capture: true, signal: ac.signal });
      window.addEventListener("blur", done, { signal: ac.signal });
      return;
    }
    clear(); setPhase("off"); setInert(false);
    document.documentElement.removeAttribute("data-splash");
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);
  const leave = useCallback((ms: number) => {
    clear(); setPhase(ms === SKIP_FADE_MS ? "skip" : "out"); document.documentElement.removeAttribute("data-splash");
    timers.current.push(window.setTimeout(finish, ms));
  }, [finish]);

  // Decide before paint, so the destination never flashes ahead of the splash.
  useIsoLayoutEffect(() => {
    if (phase !== "off" || read() !== "pending") return;
    const presenting = path.startsWith("/present") || sp.has("tour");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    write("seen");
    if (presenting || reduced) { document.documentElement.removeAttribute("data-splash"); return; }
    setPhase("in");
  }, [path, sp, phase]);

  useEffect(() => {
    if (phase !== "in") return;
    setInert(true);
    skipBtn.current?.focus({ preventScroll: true });
    timers.current.push(window.setTimeout(() => leave(FADE_MS), HOLD_MS));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); leave(SKIP_FADE_MS); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [phase, leave]);
  // Any release anywhere (even outside the overlay or window) clears the held-press flag.
  useEffect(() => {
    if (phase === "off") return;
    const up = () => { pointerDown.current = false; };
    window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    return () => { window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); };
  }, [phase]);
  useEffect(() => () => { clear(); setInert(false); document.documentElement.removeAttribute("data-splash"); }, []);

  if (phase === "off") return null;
  const swallow = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); };
  return (
    <div ref={root} className={`splash${phase === "out" ? " out" : phase === "skip" ? " out fast" : ""}`} role="dialog" aria-modal="true" aria-label="Token Compensation Dashboard"
      onPointerDown={(e) => { swallow(e); pointerDown.current = true; if (phase === "in") leave(SKIP_FADE_MS); }}
      onPointerUp={() => { pointerDown.current = false; }}
      onClick={(e) => { swallow(e); if (phase === "in") leave(SKIP_FADE_MS); }} onTouchEnd={swallow}>
      <button ref={skipBtn} type="button" className="splash-skip" onPointerDown={(e) => { swallow(e); pointerDown.current = true; if (phase === "in") leave(SKIP_FADE_MS); }}
        onClick={(e) => { swallow(e); if (phase === "in") leave(SKIP_FADE_MS); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { swallow(e); if (phase === "in") leave(SKIP_FADE_MS); } }}>Skip</button>
      <div className="splash-mark"><TokenMark size={64} /></div>
      <span className="tag splash-tag"><i aria-hidden />Fictional sample data</span>
    </div>
  );
}
