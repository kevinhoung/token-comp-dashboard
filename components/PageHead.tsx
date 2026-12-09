import { CurrencySwitcher } from "./CurrencySwitcher";
import { FX } from "@/lib/model/config";
import type { EmployeeModel } from "@/lib/model/derive";
import { Suspense } from "react";
import { fmtDate } from "@/lib/model/dates";

// Title + identity chips (title, level, location, People Manager) + currency switcher.
export function PageHead({ m, title, ccy }: { m: EmployeeModel; title?: string; ccy: string }) {
  const e = m.employee;
  return (
    <div className="head">
      <div><h1>{title ?? m.employee.display_name}</h1></div>
      <div className="headrow">
        <div className="idchips">
          <span className="idchip">{e.job_title}</span>
          <span className="idchip">Level <b>{e.level}</b></span>
          <span className="idchip">{e.location}</span>
          <span className="idchip">People Manager <b>{m.manager?.display_name ?? e.manager_name ?? "None"}</b></span>
        </div>
        <div className="head-tools">
          {ccy !== e.pay_currency ? <span className="mut small">Shown in {ccy} at the {fmtDate(FX.date)} rate; paid in {e.pay_currency}</span> : null}
          <Suspense fallback={null}><CurrencySwitcher current={ccy} pay={e.pay_currency} rates={FX.usdTo} rateDate={FX.date} source={FX.source} /></Suspense>
        </div>
      </div>
    </div>
  );
}
