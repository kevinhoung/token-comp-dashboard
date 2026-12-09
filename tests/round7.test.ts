import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from "./_src.ts";
import { PERSONAS } from '../lib/model/personas.ts';
import { buildAll } from '../lib/model/rules.ts';
import { deriveEmployee, convert } from '../lib/model/derive.ts';
import { calendarYearAverage, PRICE_ROWS, priceOn } from '../lib/model/prices.ts';
import { RATINGS } from '../lib/model/config.ts';
import { tableOn, calibrations } from '../lib/model/guidelines.ts';
import { TOKEN_SYMBOL } from "../lib/token.ts";
const asOf='2026-11-16', price={date:'2026-11-12',price_usd:10,source:'test'};
const t=buildAll(PERSONAS,asOf,price.price_usd);
test('bonuses are smaller than refreshers at every level and rating and in stored cycles',()=>{
  for(const c of calibrations(t.guidelines!)) for(const row of Object.values(tableOn(t.guidelines!,c.effective_date).table)) for(const r of Object.values(RATINGS)) assert.ok(Math.floor(row.bonus*r.multiplier)<row.refresh);
  for(const g of t.grants.filter(g=>g.grant_type==='bonus')) {const base=tableOn(t.guidelines!,g.grant_date).table[g.level!].refresh; const ref=t.grants.find(x=>x.employee_id===g.employee_id&&x.grant_date===g.grant_date&&x.grant_type==='refresh'); assert.ok(g.units < (ref?.units ?? base));}
});
test('annual vested units rise by at least 2% in smoothing years',()=>{
  for(const e of t.employees){const years=deriveEmployee(t,e.employee_id,price,asOf).years.filter(y=>y.year >= (e.employee_id === 'e_maya' ? 2023 : 2022)); assert.equal(years.at(-1)!.year,2027); for(let i=1;i<years.length;i++) { const ratio=years[i].token_units/years[i-1].token_units; assert.ok(ratio >= 1.02, `${e.employee_id} ${years[i].year}`); }}
});
test('grant value uses grant date close and Theo earns more in USD',()=>{
  for(const g of t.grants){assert.equal(g.grant_price_usd,priceOn(g.grant_date));assert.equal(g.value_usd,Math.round(g.units*priceOn(g.grant_date)!*100)/100);}
  const models=t.employees.map(e=>deriveEmployee(t,e.employee_id,price,asOf));const theo=models.find(m=>m.employee.employee_id==='e_theo')!, maya=models.find(m=>m.employee.employee_id==='e_maya')!;assert.equal(theo.employee.pay_currency,'EUR');assert.ok(convert(theo.years.find(y=>y.current)!.total,'EUR','USD')>maya.years.find(y=>y.current)!.total);
});
test('chart averages daily closes by calendar year and removed text stays removed',()=>{
  for(let year=2021;year<=2026;year++){const rows=PRICE_ROWS.filter(([d])=>d.startsWith(`${year}-`)&&d<=asOf);assert.equal(calendarYearAverage(year,asOf),rows.reduce((s,[,p])=>s+p,0)/rows.length);}
  const read=(p:string)=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');assert.ok(!read('app/e/[id]/page.tsx').includes(`Vested ${TOKEN_SYMBOL} to Date:`));assert.ok(!read('app/team/page.tsx').includes('guides are only for your own reports'));assert.ok(read('app/e/[id]/page.tsx').includes('distributionDateAverage'));
});

test('refresher fill follows the calendar year of vesting (one annual refresher fills the whole gap)', async () => {
  const { refresherTaper } = await import('../lib/model/config.ts');
  const hire = '2021-06-01', units = 10000;
  assert.equal(refresherTaper(units, hire, '2020-05-01'), 0);
  assert.equal(refresherTaper(units, hire, '2021-05-01'), 1000);
  assert.equal(refresherTaper(units, hire, '2022-11-01'), 0);
  assert.equal(refresherTaper(units, hire, '2023-05-01'), 2000);
  assert.equal(refresherTaper(units, hire, '2024-05-01'), 3000);
  assert.equal(refresherTaper(units, hire, '2025-05-01'), 4000);
});
