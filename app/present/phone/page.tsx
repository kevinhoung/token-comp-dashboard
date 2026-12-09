import Link from "next/link";
import type { Metadata } from "next";
import { requireViewer } from "@/lib/viewer";
import { one, type SP } from "@/lib/params";
import { withBase } from "@/lib/base-path";
import { PresenterPill } from "@/components/PresenterPill";
import { Suspense } from "react";
export const metadata: Metadata = { title: "Phone View" };
export const dynamic = "force-dynamic";

export default async function Phone({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { viewer, tables } = await requireViewer();
  const firstReport = tables.employees.find((e) => e.manager_id === viewer.employee_id);
  const target = one(sp.id) ?? firstReport?.employee_id ?? viewer.employee_id;
  return (
    <div className="center" style={{ gap: 16 }}>
      <div className="chips" style={{ justifyContent: "center" }}><span className="tag"><i />Fictional sample data</span><span className="chipx">Phone View · 390 px</span><Link prefetch={false} className="linkbtn" href={`/e/${target}`}>Open Full Size</Link></div>
      <div className="phone"><iframe src={withBase(`/e/${target}`)} title="Phone Preview of the Overview" /></div>
      <Suspense fallback={null}><PresenterPill /></Suspense>
    </div>
  );
}
