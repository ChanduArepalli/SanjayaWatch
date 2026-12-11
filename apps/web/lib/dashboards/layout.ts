import type { CardLayout } from "@/lib/api/types";

export const GRID_COLUMNS = 12;
// Widths are grid columns out of 12. `tiny` / `quarter` give compact tiles (e.g. a single number).
export const WIDTHS = { tiny: 2, quarter: 3, third: 4, half: 6, twoThirds: 8, full: 12 } as const;
export const MIN_HEIGHT = 1;
export const MAX_HEIGHT = 12;

type Placed = { id: string; layout: CardLayout };

/** Cards in reading order: top to bottom, then left to right. */
export function readingOrder<T extends Placed>(cards: T[]): T[] {
  return [...cards].sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x);
}

/**
 * Pack cards left to right in the given order, wrapping when a row is full. Each card keeps its
 * width and height; positions are recomputed, so cards never overlap after a move or resize.
 */
export function reflow<T extends Placed>(cards: T[]): { id: string; layout: CardLayout }[] {
  const out: { id: string; layout: CardLayout }[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const card of cards) {
    const w = Math.min(GRID_COLUMNS, Math.max(1, card.layout.w));
    const h = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, card.layout.h));
    if (x + w > GRID_COLUMNS) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    out.push({ id: card.id, layout: { x, y, w, h } });
    x += w;
    rowHeight = Math.max(rowHeight, h);
  }
  return out;
}

/** Move `movedId` to where `targetId` sits in reading order, then reflow. */
export function moveBefore<T extends Placed>(
  cards: T[],
  movedId: string,
  targetId: string,
): { id: string; layout: CardLayout }[] {
  const ordered = readingOrder(cards);
  const moved = ordered.find((c) => c.id === movedId);
  if (moved === undefined || movedId === targetId) {
    return reflow(ordered);
  }
  const without = ordered.filter((c) => c.id !== movedId);
  const at = without.findIndex((c) => c.id === targetId);
  without.splice(at === -1 ? without.length : at, 0, moved);
  return reflow(without);
}

/** Where a new card of width `w` goes: the end of the current flow. */
export function nextSlot<T extends Placed>(cards: T[], w: number, h: number): CardLayout {
  const placed = reflow([...readingOrder(cards), { id: "__new__", layout: { x: 0, y: 0, w, h } }]);
  return placed[placed.length - 1]?.layout ?? { x: 0, y: 0, w, h };
}
