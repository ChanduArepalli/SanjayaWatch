import { describe, expect, test } from "bun:test";

import { PRESETS, accentVars, formatOklch, hexToOklch, normalise, oklchToHex, parseOklch } from "./accent";

/** Relative luminance from an oklch colour (via sRGB), for contrast checks. */
function luminance(color: string): number {
  const parsed = parseOklch(color);
  if (parsed === null) throw new Error(color);
  const hex = oklchToHex(parsed);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe("colour conversion", () => {
  test("hex and oklch round-trip", () => {
    const orange = hexToOklch("#f47230");
    expect(orange).not.toBeNull();
    expect(oklchToHex(orange ?? { l: 0, c: 0, h: 0 })).toBe("#f47230");
  });

  test("parses and formats oklch", () => {
    expect(parseOklch("oklch(0.6 0.16 250)")).toEqual({ l: 0.6, c: 0.16, h: 250 });
    expect(parseOklch("oklch(60% 0.16 250)")?.l).toBe(0.6);
    expect(parseOklch("#ffffff")).toBeNull();
    expect(formatOklch({ l: 0.61234, c: 0.15999, h: 250.04 })).toBe("oklch(0.612 0.16 250)");
  });

  test("extreme picks are pulled into a usable range", () => {
    expect(normalise({ l: 0.98, c: 0.4, h: 100 })).toEqual({ l: 0.78, c: 0.22, h: 100 });
    expect(normalise({ l: 0.1, c: 0.05, h: 10 }).l).toBe(0.45);
  });
});

describe("accentVars keeps button text readable (WCAG AA 4.5:1)", () => {
  const picks = [...PRESETS.map((p) => p.color), "oklch(0.95 0.2 100)", "oklch(0.3 0.1 20)"];
  for (const color of picks) {
    test(color, () => {
      const light = accentVars(color, "light");
      const dark = accentVars(color, "dark");
      expect(contrast(light["--primary"] ?? "", light["--primary-foreground"] ?? "")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark["--primary"] ?? "", dark["--primary-foreground"] ?? "")).toBeGreaterThanOrEqual(4.5);
    });
  }
});
