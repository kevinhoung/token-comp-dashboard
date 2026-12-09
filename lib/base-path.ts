// The app is served under this prefix (basePath in next.config.ts; kept equal there by a test). Next adds it to
// <Link>, redirect() and router.push/replace on its own; withBase() is only for raw <a href>, <iframe src>,
// <meta refresh> and other plain URLs that Next does not rewrite.
export const BASE_PATH = "/tokendash";

export function withBase(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  // "/", "/?x=1" and "/#h" map to "/tokendash", "/tokendash?x=1", "/tokendash#h" (no trailing slash).
  if (path === "/" || path[1] === "?" || path[1] === "#") return BASE_PATH + path.slice(1);
  return BASE_PATH + path;
}

// Path with the prefix removed, for code that reads window.location ("/tokendash" and "/tokendash/" become "/").
export function stripBase(pathname: string): string {
  if (pathname !== BASE_PATH && !pathname.startsWith(BASE_PATH + "/")) return pathname;
  return pathname.slice(BASE_PATH.length) || "/";
}
