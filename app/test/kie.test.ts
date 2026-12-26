import { test } from "node:test";
import assert from "node:assert/strict";
import { KieProvider, resultUrl, type KieTransport } from "../src/core/providers/kie";
import { applyPriceList, creditNumber, creditsFor, findKieModel, priceText, ratioFor, resolutionButtons, resolutionFor } from "../src/core/providers/kie-models";

function fakeTransport(states: string[]) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let polls = 0;
  const t: KieTransport = {
    async json(method, url, _key, body) {
      calls.push({ method, url, body });
      if (url.includes("file-base64-upload")) return { status: 200, body: { code: 200, data: { downloadUrl: "https://tempfile.example/a.png" } } };
      if (url.endsWith("/jobs/createTask")) return { status: 200, body: { code: 200, data: { taskId: "t1" } } };
      if (url.includes("/jobs/recordInfo")) {
        const state = states[Math.min(polls++, states.length - 1)];
        return { status: 200, body: { code: 200, data: { state, resultJson: JSON.stringify({ resultUrls: ["https://cdn.example/out.png"] }), failMsg: "bad prompt" } } };
      }
      if (url.endsWith("/chat/credit")) return { status: 200, body: { code: 200, data: 100 } };
      return { status: 404, body: null };
    },
    async image(url) {
      calls.push({ method: "IMG", url });
      return { mimeType: "image/png", data: "QUJD" };
    },
  };
  return { t, calls };
}

const img = { mimeType: "image/png", data: "AAAA" };

test("kie render uploads, starts a job with the link, polls, downloads", async () => {
  const { t, calls } = fakeTransport(["waiting", "generating", "success"]);
  const p = new KieProvider("k", "nano-banana-2-1", "2K", t);
  p.pollMs = 1;
  const out = await p.render({ prompt: "make it real", images: [img], aspectRatio: "16:9" });
  assert.equal(out.image.data, "QUJD");
  const job = calls.find((c) => c.url.endsWith("/jobs/createTask"))!.body as { model: string; input: Record<string, unknown> };
  assert.equal(job.model, "nano-banana-2-1");
  assert.deepEqual(job.input.image_input, ["https://tempfile.example/a.png"]);
  assert.equal(job.input.resolution, "2K");
  assert.equal(job.input.aspect_ratio, "16:9");
  assert.equal(calls.filter((c) => c.url.includes("recordInfo")).length, 3);
  assert.equal(calls.at(-1)!.url, "https://cdn.example/out.png");
});

test("kie passes each model's own field names", async () => {
  const { t, calls } = fakeTransport(["success"]);
  const p = new KieProvider("k", "seedream/5-pro-image-to-image", "1K", t);
  p.pollMs = 1;
  await p.render({ prompt: "x", images: [img], aspectRatio: "5:4" });
  const job = calls.find((c) => c.url.endsWith("/jobs/createTask"))!.body as { input: Record<string, unknown> };
  assert.deepEqual(job.input.image_urls, ["https://tempfile.example/a.png"]);
  assert.equal(job.input.quality, "basic");
  assert.equal(job.input.aspect_ratio, "4:3"); // 5:4 is not offered, nearest is 4:3
});

test("seedream 5.5 sends size, png and an opaque background", async () => {
  const { t, calls } = fakeTransport(["success"]);
  const p = new KieProvider("k", "seedream/5-5-image-to-image", "4K", t);
  p.pollMs = 1;
  await p.render({ prompt: "x", images: [img], aspectRatio: "16:9" });
  const job = calls.find((c) => c.url.endsWith("/jobs/createTask"))!.body as { model: string; input: Record<string, unknown> };
  assert.equal(job.model, "seedream/5-5-image-to-image");
  assert.deepEqual(job.input.image_urls, ["https://tempfile.example/a.png"]);
  assert.equal(job.input.size, "2K"); // 4K is not offered, falls back to 2K
  assert.equal(job.input.background, "opaque");
  assert.equal(creditsFor(findKieModel("seedream/5-5-image-to-image"), "1K"), 3.6);
});

test("kie failures and bad keys read as plain messages", async () => {
  const { t } = fakeTransport(["fail"]);
  const p = new KieProvider("k", "gpt-image-2-image-to-image", "2K", t);
  p.pollMs = 1;
  await assert.rejects(p.render({ prompt: "x", images: [img] }), /could not make this image: bad prompt/);
  const bad: KieTransport = { json: async () => ({ status: 200, body: { code: 401, msg: "Unauthorized" } }), image: async () => img };
  await assert.rejects(new KieProvider("k", "nano-banana-2-1", "1K", bad).test(), /rejected the API key/);
  await assert.rejects(new KieProvider("", "nano-banana-2-1", "1K", bad).render({ prompt: "x", images: [img] }), /Add your Kie.ai API key/);
});

test("kie test reports the balance in credits and dollars", async () => {
  const { t } = fakeTransport([]);
  assert.match(await new KieProvider("k", "nano-banana-2-1", "1K", t).test(), /100 credits left \(about \$0\.50\)/);
});

test("kie model helpers: prices, resolutions, ratios, results", () => {
  const nb = findKieModel("nano-banana-2-1");
  assert.equal(priceText(nb, "1K"), "~$0.02");
  assert.equal(priceText(nb, "4K"), "~$0.045");
  assert.equal(priceText(findKieModel("nano-banana-pro"), "4K"), "~$0.12");
  const flash = findKieModel("seedream/5-flash-image-to-image");
  assert.equal(resolutionFor(flash, "1K"), "2K");
  assert.equal(creditsFor(flash, "1K"), 3.24);
  assert.equal(creditsFor(findKieModel("gpt-image-2-5-flare-image-to-image"), "4K"), 16);
  assert.equal(creditsFor(findKieModel("gpt-image-2-image-to-image"), "2K"), 10);
  const flare26 = findKieModel("gpt-image-2-6/flare-image-to-image");
  assert.equal(typeof creditsFor(flare26, "2K"), "number", "2.6 is token-billed: an estimate");
  assert.match(priceText(flare26, "2K"), /^est\. ~\$0\.0\d+$/);
  assert.equal(flare26.input("p", ["u"], "16:9", "2K").background, undefined, "background only at 1K");
  assert.equal(flare26.input("p", ["u"], "16:9", "1K").background, "opaque");
  assert.equal(resolutionFor(findKieModel("gpt-image-2-6/sunburst-image-to-image"), "4K"), "1K");
  assert.equal(creditNumber(3.24 * 2), "6.48");
  assert.equal(resolutionFor(findKieModel("seedream/5-pro-image-to-image"), "4K"), "2K");
  assert.equal(ratioFor(nb, "21:9"), "21:9");
  assert.equal(ratioFor(findKieModel("seedream/5-pro-image-to-image"), "4:5"), "3:4");
  assert.equal(findKieModel("unknown").id, "nano-banana-2-1");
  assert.equal(resultUrl('{"resultUrls":["u"]}'), "u");
  assert.equal(resultUrl("oops"), null);
});

test("Nano Banana 3: its own input, 8K button only on models that have 8K, price in credits and dollars", () => {
  const nb3 = findKieModel("nano-banana-3");
  assert.equal(nb3.id, "nano-banana-3");
  assert.deepEqual(nb3.input("p", ["u"], "16:9", "8K"), { prompt: "p", image_input: ["u"], aspect_ratio: "16:9", resolution: "8K", background: "auto" });
  assert.equal(creditsFor(nb3, "8K"), 18);
  assert.equal(priceText(nb3, "8K"), "~$0.09");
  assert.equal(resolutionFor(nb3, "8K"), "8K");
  assert.deepEqual(resolutionButtons(nb3), ["1K", "2K", "4K", "8K"]);
  assert.deepEqual(resolutionButtons(findKieModel("nano-banana-2-1")), ["1K", "2K", "4K"]);
  assert.equal(resolutionFor(findKieModel("nano-banana-2-1"), "8K"), "1K", "a model without 8K falls back to its first size");
});

test("a price list from the website overrides built-in prices, but only sizes the model takes", () => {
  const m = findKieModel("nano-banana-2-1");
  const before = { ...m.credits };
  assert.equal(applyPriceList({ credits: { "nano-banana-2-1": { "2K": 7 }, "seedream/5-flash-image-to-image": { "1K": 1 } } }), 1);
  assert.equal(creditsFor(m, "2K"), 7);
  assert.equal(creditsFor(m, "1K"), before["1K"]);
  assert.equal(creditsFor(findKieModel("seedream/5-flash-image-to-image"), "2K"), 3.24);
  m.credits = before;
});

test("Kie status 0 means the request never left the computer", async () => {
  const { explainKie } = await import("../src/core/providers/kie");
  assert.match(explainKie(0, ""), /No internet connection/);
});

test("GPT Image 2.6 is estimated from token billing (medium + prompt + reference images)", async () => {
  const { findKieModel, creditsFor, creditRange, isEstimate, priceText } = await import("../src/core/providers/kie-models");
  const m = findKieModel("gpt-image-2-6/flare-image-to-image");
  assert.equal(isEstimate(m, "2K"), true);
  assert.equal(creditsFor(m, "2K", { refs: 1, chars: 3016 }), 9.09); // 6.54 + 0.6786 + 1.872
  assert.equal(creditsFor(m, "1K", { refs: 0, chars: 0 }), 4.99);
  // real Sunburst bill, 2026-11-22: 754 prompt tokens, 1 reference image, 924 output tokens = 7.54
  assert.equal(creditsFor(findKieModel("gpt-image-2-6/sunburst-image-to-image"), "1K", { refs: 1, chars: 3016 }), 7.54);
  assert.deepEqual(creditRange(m, "4K", { refs: 1, chars: 3016 }), [10.96, 20.56]);
  assert.match(priceText(m, "2K", { refs: 1, chars: 3016 }), /^est\. ~\$0.045$/);
  const pub = findKieModel("nano-banana-pro");
  assert.equal(isEstimate(pub, "2K"), false);
  assert.equal(creditRange(pub, "2K"), null);
});

test("Muse Image 2 sends only the fields Kie accepts, at 1 credit", () => {
  const m = findKieModel("muse/image-2-0");
  assert.equal(creditsFor(m, "4K"), 1);
  assert.deepEqual(m.input("p", ["https://x/a.png"], "16:9", "2K"), { prompt: "p", images: ["https://x/a.png"], aspect_ratio: "16:9", resolution: "2K" });
  assert.equal("images" in m.input("p", [], "1:1", "1K"), false);
});
