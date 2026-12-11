import { describe, expect, test } from "bun:test";

import { moveBefore, nextSlot, reflow } from "./layout";

const card = (id: string, x: number, y: number, w: number, h = 4) => ({
  id,
  layout: { x, y, w, h },
});

describe("reflow", () => {
  test("wraps when a row is full and uses the tallest card as the row height", () => {
    const out = reflow([card("a", 0, 0, 8, 5), card("b", 0, 0, 6, 3), card("c", 0, 0, 6)]);
    expect(out.map((c) => c.layout)).toEqual([
      { x: 0, y: 0, w: 8, h: 5 },
      { x: 0, y: 5, w: 6, h: 3 },
      { x: 6, y: 5, w: 6, h: 4 },
    ]);
  });
});

describe("moveBefore", () => {
  test("moves a card ahead of the target and reflows", () => {
    const cards = [card("a", 0, 0, 6), card("b", 6, 0, 6), card("c", 0, 4, 12)];
    const out = moveBefore(cards, "c", "a");
    expect(out.map((c) => c.id)).toEqual(["c", "a", "b"]);
    expect(out[0]?.layout).toEqual({ x: 0, y: 0, w: 12, h: 4 });
    expect(out[1]?.layout).toEqual({ x: 0, y: 4, w: 6, h: 4 });
  });
});

describe("nextSlot", () => {
  test("fills the gap on the last row before starting a new one", () => {
    expect(nextSlot([card("a", 0, 0, 6)], 6, 4)).toEqual({ x: 6, y: 0, w: 6, h: 4 });
    expect(nextSlot([card("a", 0, 0, 8)], 6, 4)).toEqual({ x: 0, y: 4, w: 6, h: 4 });
  });
});
