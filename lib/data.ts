import "server-only";
import type { TokenPrice } from "@/lib/model/derive";
import type { RawTables } from "@/lib/model/types";
import { DATA_VALID_THROUGH } from "@/lib/model/config";
import { todayPT } from "@/lib/model/dates";
import { PERSONAS } from "@/lib/model/personas";
import { PRICE_HISTORY, lastSavedClose } from "@/lib/model/prices";
import { buildAll } from "@/lib/model/rules";

// Raw tables are built from the fictional personas as of today (PT). No network calls and no database.
// data/snapshot.json is a static export of the same tables and the test fixture; the app does not read it.
export type Source = "Static snapshot";
type Out = { tables: RawTables; source: Source; price: TokenPrice; asOf: string };
let cache: (Out & { at: number }) | null = null;
const built = new Map<string, RawTables>(); // static tables memoized per asOf date
let warned = false;

// Present price: the last close of the bundled BTC-USD daily series (data/token_price_history.json, Coinbase, fetched 2026-12-09).
export function currentPrice(): TokenPrice {
  return { date: PRICE_HISTORY.last, price_usd: lastSavedClose(), source: PRICE_HISTORY.source };
}

function staticTables(asOf: string, price: number): RawTables {
  const key = `${asOf}|${price}`;
  if (!built.has(key)) { built.clear(); built.set(key, buildAll(PERSONAS, asOf, price)); }
  return built.get(key)!;
}

export async function getTables(): Promise<Out> {
  const asOf = todayPT();
  if (cache && cache.asOf === asOf && Date.now() - cache.at < 60_000) return cache;
  if (asOf > DATA_VALID_THROUGH && !warned) {
    warned = true;
    console.warn(`Sample data is valid through ${DATA_VALID_THROUGH}; today is ${asOf}. Rebase lib/model/personas.ts.`);
  }
  const price = currentPrice();
  const out: Out = { tables: staticTables(asOf, price.price_usd), source: "Static snapshot", price, asOf };
  cache = { at: Date.now(), ...out };
  return out;
}
