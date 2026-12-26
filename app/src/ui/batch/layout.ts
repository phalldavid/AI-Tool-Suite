// Placing and fitting pictures on a free board. Pure functions.

export interface Box { x: number; y: number; w: number; h: number }
export interface View { x: number; y: number; k: number }

export const ITEM_H = 190;
const GAP = 16;

/** Rows of equal height, left to right, wrapping at about `rowW`. Returns new x, y, w, h in the same order. */
export function arrange<T extends Box>(items: T[], rowW = 760, x0 = 0, y0 = 0): T[] {
  let x = x0;
  let y = y0;
  return items.map((it) => {
    const w = Math.round((it.w / it.h) * ITEM_H);
    if (x > x0 && x + w > x0 + rowW) {
      x = x0;
      y += ITEM_H + GAP;
    }
    const out = { ...it, x, y, w, h: ITEM_H };
    x += w + GAP;
    return out;
  });
}

export function bounds(items: Box[]): Box | null {
  if (!items.length) return null;
  const x = Math.min(...items.map((i) => i.x));
  const y = Math.min(...items.map((i) => i.y));
  return { x, y, w: Math.max(...items.map((i) => i.x + i.w)) - x, h: Math.max(...items.map((i) => i.y + i.h)) - y };
}

/** The view that shows every picture, never zoomed past 100%. */
export function fitTo(items: Box[], width: number, height: number, pad = 28): View {
  const b = bounds(items);
  if (!b || width <= 0 || height <= 0) return { x: pad, y: pad, k: 1 };
  const k = Math.max(0.05, Math.min(1, (width - pad * 2) / b.w, (height - pad * 2) / b.h));
  return { k, x: (width - b.w * k) / 2 - b.x * k, y: (height - b.h * k) / 2 - b.y * k };
}

export function zoomAround(v: View, sx: number, sy: number, factor: number): View {
  const k = Math.max(0.05, Math.min(6, v.k * factor));
  return { k, x: sx - ((sx - v.x) / v.k) * k, y: sy - ((sy - v.y) / v.k) * k };
}

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
