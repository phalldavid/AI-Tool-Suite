import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../../mcp/server";

const env = {
  key: "k",
  outDir: "/tmp/drs-test",
  transport: {
    async json() { return { status: 200, body: { code: 200, data: 1000 } }; },
    async image() { return { mimeType: "image/png", data: "" }; },
  },
};
const call = async (name: string, args: object = {}) => {
  const r: any = await handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, env);
  return r.result;
};

test("lists tools", async () => {
  const r: any = await handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, env);
  assert.deepEqual(r.result.tools.map((t: any) => t.name), ["list_presets", "list_models", "compose_prompt", "estimate_cost", "check_credits", "render"]);
});
test("compose_prompt builds from a look", async () => {
  const r = await call("compose_prompt", { preset_id: "borey-villa-dusk" });
  assert.match(JSON.parse(r.content[0].text).prompt, /Avoid:/);
});
test("unknown look is a readable error", async () => {
  const r = await call("compose_prompt", { preset_id: "nope" });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /list_presets/);
});
test("render without confirm spends nothing and quotes credits and USD", async () => {
  const r = await call("render", { preset_id: "borey-villa-dusk" });
  const o = JSON.parse(r.content[0].text);
  assert.equal(o.spent, false);
  assert.match(o.cost, /credits \(about \$/);
});
test("notifications get no answer", async () => {
  assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }, env), null);
});
