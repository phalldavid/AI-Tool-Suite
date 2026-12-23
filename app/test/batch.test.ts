import test from "node:test";
import assert from "node:assert/strict";
import { planBatch, overCap, MAX_BATCH_JOBS } from "../src/core/batch";

const base = { scenes: ["Living", "Kitchen", "Bed"], lightings: [{ id: "morning", label: "Morning" }, { id: "night", label: "Night" }], models: ["nano-banana-2-1", "seedream/5-5-image-to-image"], currentModel: "nano-banana-2-1", resolution: "2K" as const, imagesPerJob: 1, billed: true };

test("scenes: one job per scene, total is the sum", () => {
  const p = planBatch({ ...base, mode: "scenes" });
  assert.equal(p.jobs.length, 3);
  assert.equal(p.jobs[0].scene, "Living");
  assert.equal(p.totalCredits, Math.round(p.jobs.reduce((a, j) => a + (j.credits ?? 0), 0) * 100) / 100);
});
test("images per job multiplies the price", () => {
  const one = planBatch({ ...base, mode: "looks" }).totalCredits!;
  const two = planBatch({ ...base, mode: "looks", imagesPerJob: 2 }).totalCredits!;
  assert.equal(two, one * 2);
});
test("models mode prices each model on its own", () => {
  const p = planBatch({ ...base, mode: "models" });
  assert.deepEqual(p.jobs.map((j) => j.model), base.models);
});
test("not billed means free", () => {
  assert.equal(planBatch({ ...base, mode: "scenes", billed: false }).totalCredits, 0);
});
test("cap: blocks only above the cap; 0 means no cap", () => {
  const p = planBatch({ ...base, mode: "scenes" });
  assert.equal(overCap(p, p.totalCredits! - 0.01), true);
  assert.equal(overCap(p, p.totalCredits!), false);
  assert.equal(overCap(p, 0), false);
});
test("never more jobs than the limit", () => {
  const scenes = Array.from({ length: 50 }, (_, i) => `S${i}`);
  assert.equal(planBatch({ ...base, mode: "scenes", scenes }).jobs.length, MAX_BATCH_JOBS);
});

test("photos: one job per ticked picture, keeps its index", () => {
  const p = planBatch({ ...base, mode: "photos", photos: [{ index: 0, name: "a.png" }, { index: 3, name: "d.png" }] });
  assert.deepEqual(p.jobs.map((j) => j.photo), [0, 3]);
  assert.equal(p.jobs[1].label, "d.png");
});
