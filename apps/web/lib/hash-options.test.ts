import { describe, expect, test } from "bun:test";

import { formatHash, parseHash } from "./hash-options";

describe("hash options", () => {
  test("reads Metabase-style fragments", () => {
    expect(parseHash("#fullscreen&refresh=60&theme=night")).toEqual({
      fullscreen: true,
      refresh: 60,
      theme: "dark",
    });
    expect(parseHash("")).toEqual({ fullscreen: false, refresh: null, theme: null });
  });

  test("ignores refresh values outside 5 s to 24 h", () => {
    expect(parseHash("#refresh=1").refresh).toBeNull();
    expect(parseHash("#refresh=abc").refresh).toBeNull();
  });

  test("round-trips", () => {
    const options = { fullscreen: true, refresh: 30, theme: "light" as const };
    expect(parseHash(formatHash(options))).toEqual(options);
    expect(formatHash({ fullscreen: false, refresh: null, theme: null })).toBe("");
  });
});
