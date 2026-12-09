import { switchPersona } from "@/app/switch/actions";
import { PresenterPill } from "@/components/PresenterPill";
import { Suspense } from "react";
export default function PresentSwitch() {
  return <div className="center"><div className="card login"><span className="tag"><i />Fictional sample data</span><h1>Switch to Theo (People Manager)</h1><form action={switchPersona}><input type="hidden" name="to" value="e_theo"/><input type="hidden" name="path" value="/team"/><input type="hidden" name="tour" value="7"/><button className="btn acc">Switch to Theo</button></form></div><Suspense fallback={null}><PresenterPill /></Suspense></div>;
}
