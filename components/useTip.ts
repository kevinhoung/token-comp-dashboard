"use client";
import { useEffect, useRef, useState } from "react";
export function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null), [pinned, setPinned] = useState<number | null>(null);
  useEffect(() => {
    if (pinned === null) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setPinned(null); setHover(null); } };
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { setPinned(null); setHover(null); } };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", down);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", down); };
  }, [pinned]);
  const toggle = (i: number | null) => setPinned((p) => i === null || p === i ? null : i);
  return { box, hover, setHover, pinned, setPinned, active: pinned ?? hover, toggle };
}
