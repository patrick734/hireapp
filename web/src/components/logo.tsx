import { SITE } from "@/config/site";

/** The Hire mark: two pillars (the client and the freelancer, green) joined by the escrow between them (violet). Drawn on a 64 grid. */
export const PILLARS = "M8 6h14v52H8zM42 6h14v52H42z";
export const BRIDGE = "M22 25h20v14H22z";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(52,211,153,0.45))" } : undefined}>
      <path d={PILLARS} fill="#34D399" />
      <path d={BRIDGE} fill="#A78BFA" />
    </svg>
  );
}

/** The brand name as a logo, in green. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
