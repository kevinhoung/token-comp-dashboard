"use client";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { TOUR, tourHref } from "@/lib/tour";
import { withBase } from "@/lib/base-path";

export function PresenterPill() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const n = Number(sp.get("tour") ?? 0);
  // Progress fill animates from the previous step's width (remembered for this tab) to this step's.
  const [fill, setFill] = useState<number | null>(null);
  useEffect(() => {
    if (!n) return;
    let prev = n;
    try { prev = Number(sessionStorage.getItem("cv_tour_last") ?? n) || n; sessionStorage.setItem("cv_tour_last", String(n)); } catch {}
    setFill(prev);
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setFill(n)); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [n]);
  useEffect(() => {
    if (!n) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.key === "ArrowRight" && n < TOUR.length) router.push(tourHref(n + 1));
      if (e.key === "ArrowLeft" && n > 1) router.push(tourHref(n - 1));
      if (e.key === "Escape") { const q = new URLSearchParams(sp.toString()); q.delete("tour"); router.push(`${path}${q.size ? "?" + q : ""}`); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, router, sp, path]);
  if (!n || !TOUR[n - 1]) return null;
  return (
    <div className="pill-island" role="navigation" aria-label="Presenter Steps">
      <a className="pi-btn" href={n > 1 ? withBase(tourHref(n - 1)) : undefined} aria-disabled={n <= 1} aria-label="Previous Step">←</a>
      <span className="pi-step">Step {n} of {TOUR.length}</span>
      <span className="pi-title">{TOUR[n - 1].title}</span>
      <span className="pi-bar" aria-hidden><i style={{ width: `${((fill ?? n) / TOUR.length) * 100}%` }} /></span>
      <a className="pi-btn" href={n < TOUR.length ? withBase(tourHref(n + 1)) : undefined} aria-disabled={n >= TOUR.length} aria-label="Next Step">→</a>
    </div>
  );
}
