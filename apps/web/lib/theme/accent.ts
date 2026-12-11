/**
 * Workspace accent colour. One oklch() colour drives the whole UI tint: filled buttons, active
 * navigation, focus rings, the logo orb and the background glow. Lightness is clamped per use so
 * text on the accent stays readable whatever colour is picked.
 */

export type Oklch = { l: number; c: number; h: number };

export const PRESETS: { name: string; color: string }[] = [
  { name: "Ocean", color: "oklch(0.6 0.16 250)" },
  { name: "Sunset", color: "oklch(0.68 0.18 45)" },
  { name: "Violet", color: "oklch(0.6 0.2 295)" },
  { name: "Rose", color: "oklch(0.64 0.2 10)" },
  { name: "Emerald", color: "oklch(0.62 0.15 160)" },
  { name: "Teal", color: "oklch(0.64 0.11 200)" },
  { name: "Amber", color: "oklch(0.74 0.16 75)" },
  { name: "Graphite", color: "oklch(0.5 0.03 260)" },
];

export const DEFAULT_ACCENT = PRESETS[0]?.color ?? "oklch(0.6 0.16 250)";

const OKLCH = /^oklch\(\s*([0-9.]+)(%?)\s+([0-9.]+)\s+([0-9.]+)\s*\)$/;

export function parseOklch(value: string | null | undefined): Oklch | null {
  const match = OKLCH.exec((value ?? "").trim());
  if (match === null) return null;
  const l = Number(match[1]) / (match[2] === "%" ? 100 : 1);
  const c = Number(match[3]);
  const h = Number(match[4]);
  if (![l, c, h].every(Number.isFinite)) return null;
  return { l, c, h };
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

export function formatOklch({ l, c, h }: Oklch): string {
  return `oklch(${round(l, 3)} ${round(c, 3)} ${round(h, 1)})`;
}

/** sRGB hex (from a colour picker) to oklch. */
export function hexToOklch(hex: string): Oklch | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (match === null || match[1] === undefined) return null;
  const n = Number.parseInt(match[1], 16);
  const channel = (shift: number): number => {
    const v = ((n >> shift) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const r = channel(16);
  const g = channel(8);
  const b = channel(0);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const c = Math.hypot(a, bb);
  const h = c < 1e-4 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { l, c, h };
}

/** oklch to sRGB hex, for the colour picker's starting value. Out-of-gamut values are clipped. */
export function oklchToHex({ l, c, h }: Oklch): string {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return `#${linear
    .map((v) => {
      const clipped = Math.min(1, Math.max(0, v));
      const encoded = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
      return Math.round(encoded * 255)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

/** Keep a picked colour usable as an accent: not too pale, not too dark, not neon. */
export function normalise(color: Oklch): Oklch {
  return {
    l: Math.min(0.78, Math.max(0.45, color.l)),
    c: Math.min(0.22, color.c),
    h: color.h,
  };
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** WCAG relative luminance of an oklch colour (via sRGB). */
export function luminance(color: Oklch): number {
  const hex = oklchToHex(color);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

export function contrastRatio(a: Oklch, b: Oklch): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const WHITE: Oklch = { l: 0.99, c: 0, h: 0 };
const INK: Oklch = { l: 0.18, c: 0.02, h: 260 };
const TARGET = 4.6;

/** Step lightness toward `direction` until text of colour `text` reaches AA contrast. */
function readable(start: Oklch, text: Oklch, direction: -1 | 1): Oklch {
  let color = start;
  for (let i = 0; i < 60 && contrastRatio(color, text) < TARGET; i += 1) {
    color = { ...color, l: clamp(color.l + direction * 0.01, 0.2, 0.95) };
  }
  return color;
}

/**
 * CSS custom properties for one accent in one mode. Filled buttons use a lightness that keeps
 * white (light mode) or near-black (dark mode) text at WCAG AA contrast.
 */
export function accentVars(color: string | null | undefined, mode: "light" | "dark"): Record<string, string> {
  const base = normalise(parseOklch(color) ?? parseOklch(DEFAULT_ACCENT) ?? { l: 0.6, c: 0.16, h: 250 });
  const { c, h } = base;
  const ink = (l: number, chroma = c): string => formatOklch({ l, c: chroma, h });
  if (mode === "dark") {
    const fill = readable({ l: clamp(base.l + 0.1, 0.72, 0.82), c, h }, INK, 1);
    return {
      "--primary": formatOklch(fill),
      "--primary-foreground": "oklch(0.18 0.02 260)",
      "--ring": ink(clamp(base.l + 0.1, 0.72, 0.82)),
      "--accent": ink(0.32, c * 0.35),
      "--accent-foreground": "oklch(0.97 0 0)",
      "--accent-ink": ink(clamp(base.l + 0.08, 0.7, 0.8)),
      "--glow-1": ink(0.45, c * 0.8),
      "--glow-2": formatOklch({ l: 0.42, c: 0.12, h: (h + 60) % 360 }),
      "--orb-light": ink(0.85, c * 0.6),
      "--orb-dark": ink(0.5, c),
    };
  }
  const fill = readable({ l: clamp(base.l, 0.45, 0.58), c, h }, WHITE, -1);
  return {
    "--primary": formatOklch(fill),
    "--primary-foreground": "oklch(0.99 0 0)",
    "--ring": ink(clamp(base.l, 0.5, 0.62)),
    "--accent": ink(0.95, c * 0.25),
    "--accent-foreground": ink(0.3, c * 0.8),
    "--accent-ink": ink(clamp(base.l, 0.55, 0.66)),
    "--glow-1": ink(0.86, c * 0.55),
    "--glow-2": formatOklch({ l: 0.84, c: 0.08, h: (h + 60) % 360 }),
    "--orb-light": ink(0.92, c * 0.4),
    "--orb-dark": ink(0.6, c),
  };
}
