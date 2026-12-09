"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { switchPersona } from "@/app/switch/actions";
export type SwitchPerson = { id: string; name: string; initials: string; job_title: string };
export function PersonaSwitcher({ current, people }: { current: SwitchPerson; people: SwitchPerson[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const path = usePathname(), query = useSearchParams();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside); };
  }, [open]);
  return <div className="ccy persona-switcher" ref={box}>
    <button ref={trigger} type="button" className="who-chip" title="Switch Person" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} data-tour="person"><span className="avatar sm">{current.initials}</span><span className="who-name">{current.name}</span><span aria-hidden>▾</span></button>
    {open && <><div className="menu-backdrop" aria-hidden onClick={() => { setOpen(false); trigger.current?.focus(); }} /><div className="menu person-menu" role="menu" aria-label="Switch Person"><div className="person-menu-head">Switch Person</div>{people.map((p) => <form action={switchPersona} key={p.id}><input type="hidden" name="to" value={p.id}/><input type="hidden" name="path" value={path}/><input type="hidden" name="ccy" value={query.get("ccy") ?? ""}/><input type="hidden" name="tour" value={query.get("tour") ?? ""}/><button role="menuitem" className={`menu-item${p.id === current.id ? " on" : ""}`} type="submit"><span className="dot" aria-hidden/><span><b>{p.name}</b><small>{p.job_title}</small></span></button></form>)}</div></>}
  </div>;
}
