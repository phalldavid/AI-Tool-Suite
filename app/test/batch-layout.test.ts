import test from "node:test";
import assert from "node:assert/strict";
import { arrange, fitTo, zoomAround, intersects, ITEM_H } from "../src/ui/batch/layout";

const pic = (w: number, h: number) => ({ x: 999, y: 999, w, h });

test("arrange wraps into rows and keeps each picture's shape", () => {
  const a = arrange([pic(400, 300), pic(400, 300), pic(400, 300), pic(400, 300)], 600);
  assert.equal(a[0].h, ITEM_H);
  assert.ok(Math.abs(a[0].w / a[0].h - 4 / 3) < 0.01);
  assert.ok(a[3].y > a[0].y);
  assert.equal(intersects(a[0], a[1]), false);
});
test("fit puts everything inside the board", () => {
  const items = arrange([pic(4, 3), pic(4, 3), pic(4, 3)], 5000);
  const v = fitTo(items, 400, 300);
  for (const i of items) assert.ok(v.x + i.x * v.k >= 0 && v.x + (i.x + i.w) * v.k <= 400.5);
});
test("zoom keeps the point under the cursor still", () => {
  const v = { x: 10, y: 20, k: 1 };
  const n = zoomAround(v, 100, 100, 2);
  assert.equal((100 - n.x) / n.k, (100 - v.x) / v.k);
});
