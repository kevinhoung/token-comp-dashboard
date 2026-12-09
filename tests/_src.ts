// readFileSync for copy checks: in .ts/.tsx source the token label is written as {TOKEN_SYMBOL} or ${TOKEN_SYMBOL};
// resolve it so tests compare against the text a user sees.
import { readFileSync as fsRead } from "node:fs";
import { TOKEN_SYMBOL } from "../lib/token.ts";

export function readFileSync(path: string | URL, encoding: BufferEncoding): string {
  const s = fsRead(path, encoding);
  return /\.tsx?$/.test(String(path)) ? s.replaceAll("${TOKEN_SYMBOL}", TOKEN_SYMBOL).replaceAll("{TOKEN_SYMBOL}", TOKEN_SYMBOL) : s;
}
