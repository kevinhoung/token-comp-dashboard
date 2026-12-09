// Token Timeline marker rows: one Grants row (Hire, Promotion, Downlevel events and grants) and one Vests row.
// Everything on the same date merges into one marker, so nothing hides under another; the tooltip lists every item.
import { CYCLE_GRANT_VEST_MONTHS, NEW_HIRE_VESTING, type CycleGrantType } from "./model/config.ts";
import type { TimelineEvent } from "./model/derive.ts";

export type MarkerRow = "grant" | "vest";
export interface Marker { row: MarkerRow; date: string; items: TimelineEvent[]; kinds: string[] } // kinds = color keys, one per dot

// Color key for an event: a hire grant is "hire", other grants use their grant type; salary events use their kind.
export const markKind = (e: TimelineEvent) => (e.kind === "grant" ? (e.grant!.type === "new_hire" ? "hire" : e.grant!.type) : e.kind);
const ORDER = ["hire", "promotion", "downlevel", "bonus", "refresh", "vest"];

export function markerRows(events: TimelineEvent[]): { grants: Marker[]; vests: Marker[] } {
  const by = (row: MarkerRow, list: TimelineEvent[]) => {
    const m = new Map<string, TimelineEvent[]>();
    for (const e of list) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({
      row, date, items, kinds: [...new Set(items.map(markKind))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    }));
  };
  return {
    grants: by("grant", events.filter((e) => e.kind !== "merit" && e.kind !== "vest")),
    vests: by("vest", events.filter((e) => e.kind === "vest")),
  };
}

// Vesting schedule in words, from config: "30/40/20/10 over 4 years" for Hire, "100% after 6 months" for Bonus,
// "100% after 12 months" for Refresher and Promotion.
export const vestingText = (grantType: string) => grantType === "new_hire"
  ? `${NEW_HIRE_VESTING.map((f) => Math.round(f * 100)).join("/")} over ${NEW_HIRE_VESTING.length} years`
  : `100% after ${CYCLE_GRANT_VEST_MONTHS[grantType as CycleGrantType]} months`;
