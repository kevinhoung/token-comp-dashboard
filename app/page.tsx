import { RootLanding } from "@/components/Splash";
import { getViewer } from "@/lib/viewer";
import { withBase } from "@/lib/base-path";
export const dynamic = "force-dynamic";
// No sign-in: the viewer is the selected sample persona (Maya by default). Rendered (not a server redirect) so the
// start-up screen can play on the first landing here; RootLanding then replaces / with the persona's home page.
export default async function Home() {
  const { viewer, tables } = await getViewer();
  const to = tables.employees.some((e) => e.manager_id === viewer.employee_id) ? "/team" : `/e/${viewer.employee_id}`;
  return (
    <div className="center">
      <RootLanding to={to} />
      <noscript><meta httpEquiv="refresh" content={`0; url=${withBase(to)}`} /></noscript>
      <a className="linkbtn" href={withBase(to)}>Open the dashboard →</a>
    </div>
  );
}
