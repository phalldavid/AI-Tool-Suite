// Image models on Kie.ai that the model picker offers: a few per family, so the
// choice stays simple. This list is the one place to edit (for example to
// add or swap a model when Kie releases a new one). Ids, inputs and
// prices come from docs.kie.ai and kie.ai/pricing (GPT and Seedream Flash
// prices from David, 2026-10-24). Prices are Kie credits per image; they
// change often, so the app also loads prices.json from the website (see
// applyPriceList) and that file wins over the numbers here.

export type KieResolution = "1K" | "2K" | "4K" | "8K";

/** The sizes a model can make, in the order the buttons show. 8K appears only on models that have it. */
export function resolutionButtons(m: KieModel): KieResolution[] {
  return m.resolutions.includes("8K") ? ["1K", "2K", "4K", "8K"] : ["1K", "2K", "4K"];
}

export interface KieModel {
  id: string;
  family: KieFamilyId;
  label: string;
  /** one line under the label in the dropdown */
  note: string;
  /** model id to use when there is no input image, if the model has one */
  textId?: string;
  /** Kie credits per image by resolution; absent = not published */
  credits?: Partial<Record<KieResolution, number>>;
  /** Token-billed models: reference output credits per image (16:9, from kie.ai) by quality. */
  tokenCredits?: Partial<Record<KieResolution, { low: number; medium: number; high: number }>>;
  /** short name on the model card, e.g. "2.5 Flare" */
  short: string;
  /** resolutions the model takes; the first is used when the chosen one is not listed */
  resolutions: KieResolution[];
  /** aspect ratios the model takes */
  ratios: string[];
  /** builds the model's own "input" object */
  input(prompt: string, imageUrls: string[], ratio: string, res: KieResolution): Record<string, unknown>;
}

export type KieFamilyId = "nano" | "gpt" | "seedream" | "muse";

export interface KieFamily {
  id: KieFamilyId;
  label: string;
  maker: string;
  badge: string;
  /** one short line on what the family is good at */
  bestFor: string;
}

export const KIE_FAMILIES: KieFamily[] = [
  { id: "nano", label: "Nano Banana", maker: "Google", badge: "Fast", bestFor: "Fast all-rounder, keeps your geometry" },
  { id: "gpt", label: "GPT Image", maker: "OpenAI", badge: "Text", bestFor: "Best at signs and lettering" },
  { id: "seedream", label: "Seedream", maker: "ByteDance", badge: "2K", bestFor: "Rich materials, up to 2K" },
  { id: "muse", label: "Muse Image", maker: "Meta", badge: "1 credit", bestFor: "Low cost, up to 10 pictures" },
];

// Google's list for Nano Banana Pro.
const GOOGLE_RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];

const GPT_RATIOS = ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "2:1", "1:2", "3:1", "1:3", "21:9", "9:21", "5:4", "4:5"];

const nanoInput = (prompt: string, urls: string[], ratio: string, res: KieResolution) => ({
  prompt,
  image_input: urls,
  aspect_ratio: ratio,
  resolution: res,
  output_format: "png",
});

/** Reference output credits for GPT Image 2.6 (kie.ai/gpt-image-2-6, 16:9, 2026-11-21). */
const GPT26_TOKEN_CREDITS: NonNullable<KieModel["tokenCredits"]> = {
  "1K": { low: 2.72, medium: 4.99, high: 5.82 },
  "2K": { low: 3.56, medium: 6.54, high: 7.63 },
  "4K": { low: 8.41, medium: 15.42, high: 18.01 },
};
/**
 * Input side, from a real Sunburst bill (2026-11-22, 7.54 credits): the prompt costs
 * 0.0009 credits per token (about 4 characters each), and one reference image was 1,300
 * tokens = 1.872 credits. Output was 924 tokens = 4.99 credits (the 1K medium 16:9 figure).
 */
const TEXT_CREDITS_PER_TOKEN = 0.0009;
const CHARS_PER_TOKEN = 4;
const TOKEN_REF_CREDITS = 1.872;
/** Prompt length assumed when the caller does not know it. */
const DEFAULT_PROMPT_CHARS = 2400;

export interface CostContext {
  /** reference images sent (default 1) */
  refs?: number;
  /** prompt length in characters */
  chars?: number;
}
function inputCredits(c: CostContext): number {
  return ((c.chars ?? DEFAULT_PROMPT_CHARS) / CHARS_PER_TOKEN) * TEXT_CREDITS_PER_TOKEN + TOKEN_REF_CREDITS * Math.max(0, c.refs ?? 1);
}

export const KIE_MODELS: KieModel[] = [
  {
    id: "nano-banana-2-1",
    family: "nano",
    label: "Nano Banana 2.1",
    note: "Newest, cheapest, good all-rounder",
    short: "2.1",
    credits: { "1K": 4, "2K": 6, "4K": 9 },
    resolutions: ["1K", "2K", "4K"],
    ratios: ["1:1", "2:3", "3:2", "1:4", "4:1", "3:4", "4:3", "4:5", "5:4", "1:8", "8:1", "9:16", "16:9", "21:9"],
    input: nanoInput,
  },
  {
    // Nano Banana 3 (Google, released 2026-12-08). Source: docs.kie.ai/market/google/nano-banana-3
    // (2026-12-09): model "nano-banana-3"; input is prompt, image_input (up to 14), aspect_ratio,
    // resolution 1K to 8K and background. Prices are from the kie.ai/nano-banana-3 table read on
    // 2026-12-09 (4 / 6 / 9 / 18 credits); that page also said "not live yet", so confirm the model
    // and prices in the Kie dashboard. prices.json on the website wins over these numbers.
    id: "nano-banana-3",
    family: "nano",
    label: "Nano Banana 3",
    note: "Newest Google model, up to 8K",
    short: "3",
    credits: { "1K": 4, "2K": 6, "4K": 9, "8K": 18 },
    resolutions: ["1K", "2K", "4K", "8K"],
    ratios: ["1:1", "2:3", "3:2", "1:4", "4:1", "3:4", "4:3", "4:5", "5:4", "1:8", "8:1", "9:16", "16:9", "21:9"],
    input: (prompt, urls, ratio, res) => ({
      prompt,
      image_input: urls,
      aspect_ratio: ratio,
      resolution: res,
      background: "auto",
    }),
  },
  {
    id: "nano-banana-pro",
    family: "nano",
    label: "Nano Banana Pro",
    note: "Best detail and text, slower",
    short: "Pro",
    credits: { "1K": 18, "2K": 18, "4K": 24 },
    resolutions: ["1K", "2K", "4K"],
    ratios: GOOGLE_RATIOS,
    input: nanoInput,
  },
  {
    // GPT Image 2.6 Flare. Source: kie.ai/gpt-image-2-6 (2026-11-16); the docs.kie.ai page
    // (docs.kie.ai/market/gpt/gpt-image-2-6-flare-image-to-image) could not be read that day.
    // Kie bills 2.6 by tokens, not per image, so credits are left out ("price on kie.ai").
    // "background" is only accepted at 1K, so it is sent only then.
    id: "gpt-image-2-6/flare-image-to-image",
    tokenCredits: GPT26_TOKEN_CREDITS,
    family: "gpt",
    label: "GPT Image 2.6 Flare",
    short: "2.6 Flare",
    note: "Newest GPT, quicker",
    resolutions: ["1K", "2K", "4K"],
    ratios: GPT_RATIOS,
    input: (prompt, urls, ratio, res) => ({
      prompt,
      input_urls: urls,
      aspect_ratio: ratio,
      resolution: res,
      output_format: "png",
      ...(res === "1K" ? { background: "opaque" } : {}),
    }),
  },
  {
    // GPT Image 2.6 Sunburst. Source: docs.kie.ai/market/gpt/gpt-image-2-6-sunburst-image-to-image
    // and kie.ai/gpt-image-2-6 (2026-11-16). The docs example sends resolution "1K"; no other
    // size is published, so it is offered at 1K only. Token-billed, so credits are left out.
    id: "gpt-image-2-6/sunburst-image-to-image",
    tokenCredits: GPT26_TOKEN_CREDITS,
    family: "gpt",
    label: "GPT Image 2.6 Sunburst",
    short: "2.6 Sunburst",
    note: "Newest GPT, best detail, 1K",
    resolutions: ["1K"],
    ratios: ["1:1", "16:9", "9:16", "3:2", "2:3", "21:9", "4:3"],
    input: (prompt, urls, ratio, res) => ({ prompt, input_urls: urls, aspect_ratio: ratio, resolution: res, background: "opaque", output_format: "png" }),
  },
  {
    id: "gpt-image-2-5-flare-image-to-image",
    family: "gpt",
    label: "GPT Image 2.5 Flare",
    short: "2.5 Flare",
    note: "Quicker GPT, fixed price",
    credits: { "1K": 6, "2K": 10, "4K": 16 },
    resolutions: ["1K", "2K", "4K"],
    ratios: GPT_RATIOS,
    input: (prompt, urls, ratio, res) => ({ prompt, input_urls: urls, aspect_ratio: ratio, resolution: res, background: "opaque" }),
  },
  {
    id: "gpt-image-2-5-sunburst-image-to-image",
    family: "gpt",
    label: "GPT Image 2.5 Sunburst",
    short: "2.5 Sunburst",
    note: "Detailed GPT, up to 4K",
    credits: { "1K": 6, "2K": 10, "4K": 16 },
    resolutions: ["1K", "2K", "4K"],
    ratios: GPT_RATIOS,
    input: (prompt, urls, ratio, res) => ({ prompt, input_urls: urls, aspect_ratio: ratio, resolution: res, background: "opaque" }),
  },
  {
    id: "gpt-image-2-image-to-image",
    family: "gpt",
    label: "GPT Image 2",
    short: "2",
    note: "Strong at signs and lettering",
    textId: "gpt-image-2-text-to-image",
    credits: { "1K": 6, "2K": 10, "4K": 16 },
    resolutions: ["1K", "2K", "4K"],
    ratios: GPT_RATIOS,
    input: (prompt, urls, ratio, res) => (urls.length ? { prompt, input_urls: urls, aspect_ratio: ratio, resolution: res } : { prompt, aspect_ratio: ratio, resolution: res }),
  },
  {
    // kie.ai/seedream-5-5 (2026-11-11): 1K and 1.5K cost the same, so only 1K and 2K are offered.
    id: "seedream/5-5-image-to-image",
    family: "seedream",
    label: "Seedream 5.5",
    note: "Newest Seedream, 1K or 2K",
    short: "5.5",
    credits: { "1K": 3.6, "2K": 6.3 },
    resolutions: ["2K", "1K"],
    ratios: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
    input: (prompt, urls, ratio, res) => ({
      prompt,
      image_urls: urls,
      aspect_ratio: ratio,
      size: res,
      output_format: "png",
      background: "opaque",
    }),
  },
  {
    id: "seedream/5-pro-image-to-image",
    family: "seedream",
    label: "Seedream 5.0 Pro",
    note: "1K or 2K, rich materials",
    short: "5.0 Pro",
    credits: { "1K": 7, "2K": 14 },
    resolutions: ["2K", "1K"],
    ratios: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
    input: (prompt, urls, ratio, res) => ({
      prompt,
      image_urls: urls,
      aspect_ratio: ratio,
      quality: res === "1K" ? "basic" : "high",
      output_format: "png",
      nsfw_checker: false,
    }),
  },
  {
    id: "seedream/5-flash-image-to-image",
    family: "seedream",
    label: "Seedream 5 Flash",
    short: "5 Flash",
    note: "Fastest Seedream, 2K only",
    // Same price at every size on Kie, so it is locked to 2K.
    credits: { "2K": 3.24 },
    resolutions: ["2K"],
    ratios: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
    input: (prompt, urls, ratio, res) => ({
      prompt,
      image_urls: urls,
      aspect_ratio: ratio,
      size: res,
      output_format: "png",
      nsfw_checker: false,
    }),
  },
  {
    // Muse Image 2 (Meta, on Kie.ai). Source: docs.kie.ai/market/muse/image-2-0 and kie.ai/pricing
    // (2026-12-25): 1 credit per image at 1K or 2K; input is prompt, images (up to 10 public links),
    // aspect_ratio and resolution; any other field is refused (422). Only "webp" appears as an
    // output_format, so none is sent. Meta's geographic use policy lists Cambodia as restricted for
    // Meta's own Model API; whether that covers use through Kie has not been confirmed.
    id: "muse/image-2-0",
    family: "muse",
    label: "Muse Image 2",
    short: "2",
    note: "Meta restricts its own API in Cambodia",
    credits: { "1K": 1, "2K": 1 },
    resolutions: ["2K", "1K"],
    ratios: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9", "1:4", "4:1"],
    input: (prompt, urls, ratio, res) => ({ prompt, ...(urls.length ? { images: urls.slice(0, 10) } : {}), aspect_ratio: ratio, resolution: res }),
  },
];

export const DEFAULT_KIE_MODEL = "nano-banana-2-1";

export function findKieModel(id: string): KieModel {
  return KIE_MODELS.find((m) => m.id === id) ?? KIE_MODELS[0];
}

export function modelsIn(family: KieFamilyId): KieModel[] {
  return KIE_MODELS.filter((m) => m.family === family);
}

/** The resolution actually sent: the chosen one if the model has it, else its first. */
export function resolutionFor(m: KieModel, wanted: KieResolution): KieResolution {
  return m.resolutions.includes(wanted) ? wanted : m.resolutions[0];
}

/** Kie credits are bought at 200 per US dollar (list rate). */
export const USD_PER_CREDIT = 0.005;

/** True when the price is an estimate from token billing, not a published per-image price. */
export function isEstimate(m: KieModel, wanted: KieResolution): boolean {
  return !m.credits?.[resolutionFor(m, wanted)] && !!m.tokenCredits?.[resolutionFor(m, wanted)];
}

/**
 * Credits per image at the resolution used, or null when Kie does not publish the price.
 * Token-billed models give an estimate: medium quality (what we send) plus the prompt and
 * the reference images (see CostContext).
 */
export function creditsFor(m: KieModel, wanted: KieResolution, ctx: CostContext = {}): number | null {
  const r = resolutionFor(m, wanted);
  const fixed = m.credits?.[r];
  if (fixed !== undefined) return fixed;
  const t = m.tokenCredits?.[r];
  if (!t) return null;
  return Math.round((t.medium + inputCredits(ctx)) * 100) / 100;
}

/** Low and high estimate (quality low to high) for token-billed models, else null. */
export function creditRange(m: KieModel, wanted: KieResolution, ctx: CostContext = {}): [number, number] | null {
  const t = m.tokenCredits?.[resolutionFor(m, wanted)];
  if (!t || !isEstimate(m, wanted)) return null;
  const extra = inputCredits(ctx);
  return [Math.round((t.low + extra) * 100) / 100, Math.round((t.high + extra) * 100) / 100];
}

/** Price per image in USD at the resolution used, or null when Kie does not publish it. */
export function priceFor(m: KieModel, wanted: KieResolution, ctx: CostContext = {}): number | null {
  const c = creditsFor(m, wanted, ctx);
  return c === null ? null : c * USD_PER_CREDIT;
}

export function priceText(m: KieModel, wanted: KieResolution, ctx: CostContext = {}): string {
  const p = priceFor(m, wanted, ctx);
  if (p === null) return "price on kie.ai";
  return `${isEstimate(m, wanted) ? "est. " : ""}~$${p < 0.1 ? p.toFixed(3).replace(/0$/, "") : p.toFixed(2)}`;
}

/** 6 stays 6, 3.24 stays 3.24, 6.480001 becomes 6.48. */
export function creditNumber(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** A price list from the website: { "credits": { "<model id>": { "2K": 6 } } }. */
export interface PriceList {
  updated?: string;
  credits: Record<string, Partial<Record<KieResolution, number>>>;
}

/** Applies a price list over the built-in prices; returns how many models changed. */
export function applyPriceList(list: PriceList): number {
  let n = 0;
  for (const m of KIE_MODELS) {
    const next = list.credits?.[m.id];
    if (!next) continue;
    const clean = Object.fromEntries(Object.entries(next).filter(([r, v]) => (m.resolutions as string[]).includes(r) && typeof v === "number" && v > 0 && v < 1000));
    if (!Object.keys(clean).length) continue;
    if (JSON.stringify(clean) !== JSON.stringify(m.credits)) n++;
    m.credits = { ...m.credits, ...clean };
  }
  return n;
}

/** The model's own ratio closest to the wanted one. */
export function ratioFor(m: KieModel, wanted?: string): string {
  if (!wanted) return m.ratios.includes("1:1") ? "1:1" : m.ratios[0];
  if (m.ratios.includes(wanted)) return wanted;
  const value = (r: string) => {
    const [a, b] = r.split(":").map(Number);
    return Math.log(a / b);
  };
  const target = value(wanted);
  return m.ratios.reduce((best, r) => (Math.abs(value(r) - target) < Math.abs(value(best) - target) ? r : best));
}

