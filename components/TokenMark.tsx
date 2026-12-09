import { TOKEN_SYMBOL } from "@/lib/token";
import { units } from "@/lib/format";

// The token mark: a ₿ glyph in a round badge. "blue" = Bitcoin-orange (#F7931A) badge with a white glyph; "white" and "black" are
// one-colour variants for dark and neutral backgrounds.
// Bold ₿ drawn as one path (same as app/icon.svg): B outline with two strokes above and below, minus the two counters.
const GLYPH = "M9.5 9H12V6H14V9H16V6H18V9A3.375 3.375 0 0 1 18 15.75H18.9A3.625 3.625 0 0 1 18.9 23H18V26H16V23H14V26H12V23H9.5Z"
  + "M12.7 11.3H16.7A1.65 1.65 0 0 1 16.7 14.6H12.7ZM12.7 16.9H17.9A1.9 1.9 0 0 1 17.9 20.7H12.7Z";
export function TokenMark({ size = 16, variant = "blue", title }: { size?: number; variant?: "blue" | "white" | "black"; title?: string }) {
  const bg = variant === "blue" ? "#F7931A" : variant === "white" ? "#FFFFFF" : "currentColor";
  const fg = variant === "white" ? "#F7931A" : "#FFFFFF";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true} aria-label={title} className="tokenmark" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="16" fill={bg} />
      <path d={GLYPH} fillRule="evenodd" fill={fg} />
    </svg>
  );
}
export function TokenAmount({ n, size = 14 }: { n: number; size?: number }) {
  return <span className="tokenamt"><TokenMark size={size} /> {units(n)} <span className="unit">{TOKEN_SYMBOL}</span></span>;
}
