import test from "node:test";
import assert from "node:assert/strict";
import { planBatch, overCap, batchRefLines, MAX_BATCH_JOBS } from "../src/core/batch";

const pics = [{ id: "a", name: "a.png" }, { id: "b", name: "b.png" }, { id: "c", name: "c.png" }];
const base = { pictures: pics, lights: [], models: [], currentModel: "nano-banana-2-1", resolution: "2K" as const, imagesPerJob: 1, billed: true };
const morningNight = [{ id: "morning", label: "Morning" }, { id: "night", label: "Night" }];

test("one job per picture with the current light and model", () => {
  const p = planBatch(base);
  assert.deepEqual(p.jobs.map((j) => j.pic), ["a", "b", "c"]);
  assert.equal(p.jobs[0].lighting, undefined);
  assert.equal(p.jobs[0].model, "nano-banana-2-1");
});
test("pictures × lights × models, grouped so views can match", () => {
  const p = planBatch({ ...base, lights: morningNight, models: ["nano-banana-2-1", "seedream/5-5-image-to-image"] });
  assert.equal(p.jobs.length, 12);
  assert.equal(new Set(p.jobs.map((j) => j.group)).size, 4);
  assert.equal(p.jobs[0].group, p.jobs[2].group);
});
test("images per picture multiplies the price", () => {
  assert.equal(planBatch({ ...base, imagesPerJob: 2 }).totalCredits, planBatch(base).totalCredits! * 2);
});
test("not billed means free", () => {
  assert.equal(planBatch({ ...base, billed: false }).totalCredits, 0);
});
test("cap blocks only above the cap; 0 means no cap", () => {
  assert.equal(overCap(30, 29), true);
  assert.equal(overCap(30, 30), false);
  assert.equal(overCap(30, 0), false);
});
test("renders over the limit are counted, not silently lost", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, name: `${i}` }));
  const p = planBatch({ ...base, pictures: many });
  assert.equal(p.jobs.length, MAX_BATCH_JOBS);
  assert.equal(p.dropped, 6);
});
test("reference lines number the extra images correctly", () => {
  const l = batchRefLines(3, 2, true);
  assert.match(l[0], /Images 3, 4 are style references/);
  assert.match(l[1], /Image 5 is an earlier render/);
  assert.deepEqual(batchRefLines(2, 0, false), []);
});
