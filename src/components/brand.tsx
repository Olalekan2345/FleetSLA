import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * FleetSLA logo, cut from the supplied brand sheet (see scripts/assets/build_brand_assets.py).
 * `inverted` selects the white-wordmark artwork for navy backgrounds.
 * `tagline` adds "Intelligent Logistics Agreements" under the wordmark (use at ≥ 180px wide).
 */
const ART = {
  light: { src: "/brand/fleetsla-wordmark.png", w: 900, h: 247 },
  lightTagline: { src: "/brand/fleetsla-lockup.png", w: 900, h: 247 },
  dark: { src: "/brand/fleetsla-wordmark-dark.png", w: 443, h: 124 },
  darkTagline: { src: "/brand/fleetsla-lockup-dark.png", w: 443, h: 124 },
} as const;

const HEIGHT = { sm: 30, md: 38, lg: 52 } as const;

export function Logo({
  inverted = false,
  tagline = false,
  size = "sm",
  className,
  preload = false,
}: {
  inverted?: boolean;
  tagline?: boolean;
  size?: keyof typeof HEIGHT;
  className?: string;
  preload?: boolean;
}) {
  const art = ART[`${inverted ? "dark" : "light"}${tagline ? "Tagline" : ""}` as keyof typeof ART];
  const h = HEIGHT[size];
  const w = Math.round((art.w / art.h) * h);
  return (
    <Image
      src={art.src}
      alt="FleetSLA"
      width={w}
      height={h}
      preload={preload}
      className={cn("h-auto select-none", className)}
      style={{ width: w, height: "auto" }}
    />
  );
}

/** The shield-and-truck mark on its own. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return <Image src="/brand/fleetsla-mark.png" alt="" aria-hidden="true" width={size} height={Math.round(size * (264 / 320))} className={className} />;
}
