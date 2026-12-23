import test from "node:test";
import assert from "node:assert/strict";
import { BUILT_IN_PRESETS } from "../src/core/presets";
import { LIGHTING, INTERIOR_SKY } from "../src/core/prompt";
import { CONTEXT_GROUPS } from "../src/core/context";

test("built-in preset ids are unique and point at real lighting and places", () => {
  const ids = BUILT_IN_PRESETS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  const light = new Set([...LIGHTING.map((l) => l.id), ...Object.keys(INTERIOR_SKY)]);
  const places = new Set(CONTEXT_GROUPS.flatMap((g) => g.items.map((i) => i.id)));
  for (const p of BUILT_IN_PRESETS) {
    assert.ok(light.has(p.lighting) || /^time:\d\d:\d\d$/.test(p.lighting), `${p.id}: lighting ${p.lighting}`);
    assert.ok(p.environment === "keep" || places.has(p.environment), `${p.id}: place ${p.environment}`);
  }
});
