export type Status = { kind: "promotion" | "downlevel" | "rating"; label: string };
export function StatusPill({ status }: { status?: Status | null }) {
  if (!status) return null;
  return <span className={`status-pill ${status.kind}`}>{status.kind !== "rating" && <span aria-hidden>{status.kind === "promotion" ? "↑" : "↓"}</span>}{status.label}</span>;
}
