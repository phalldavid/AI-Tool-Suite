// David Render Studio MCP server. Lets an AI assistant (Claude, Cursor, etc.)
// list the looks, build a prompt, check the price and run a render on the
// user's own Kie.ai key. It talks JSON-RPC over stdin/stdout (the MCP stdio
// way) and has no packages to install. Nothing is spent until the assistant
// calls `render` with confirm: true.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { BUILT_IN_PRESETS } from "../app/src/core/presets";
import { buildRenderPrompt, DEFAULT_AVOID } from "../app/src/core/prompt";
import {
  DEFAULT_KIE_MODEL, KIE_MODELS, USD_PER_CREDIT, creditsFor, findKieModel, resolutionFor,
  type KieResolution,
} from "../app/src/core/providers/kie-models";
import { KieProvider, type KieTransport } from "../app/src/core/providers/kie";
import type { ImageData64 } from "../app/src/core/types";

export interface McpEnv {
  key: string;
  outDir: string;
  transport: KieTransport;
}

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(args: Record<string, unknown>, env: McpEnv): Promise<unknown>;
}

const money = (credits: number | null) =>
  credits === null ? "price on kie.ai" : `${credits} credits (about $${(credits * USD_PER_CREDIT).toFixed(3)})`;

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);

function pickPreset(id: string) {
  const p = BUILT_IN_PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`No look with id "${id}". Call list_presets to see the ids.`);
  return p;
}

function composePrompt(args: Record<string, unknown>, hasImage: boolean): string {
  if (str(args.prompt)) return str(args.prompt);
  const preset = pickPreset(str(args.preset_id));
  const prompt = buildRenderPrompt({
    preset,
    notes: str(args.notes),
    hasLinePass: false,
    look: args.look === "cgi" ? "cgi" : "photo",
  });
  const avoid = str(args.avoid, DEFAULT_AVOID);
  return `${prompt}\n\nAvoid: ${avoid}.${hasImage ? "" : ""}`;
}

function loadImage(args: Record<string, unknown>): ImageData64 | null {
  const p = str(args.image_path);
  if (!p) return null;
  const ext = extname(p).toLowerCase();
  const mimeType = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".png" ? "image/png" : "";
  if (!mimeType) throw new Error("image_path must be a .png, .jpg or .jpeg file.");
  return { mimeType, data: readFileSync(p).toString("base64") };
}

export const TOOLS: Tool[] = [
  {
    name: "list_presets",
    description: "List the built-in looks (project type, lighting, environment). Use an id from here in compose_prompt or render.",
    inputSchema: { type: "object", properties: { project_type: { type: "string", enum: ["exterior", "interior", "aerial", "sketch"] } } },
    async run(a) {
      const t = str(a.project_type);
      return BUILT_IN_PRESETS.filter((p) => !t || p.projectType === t).map((p) => ({
        id: p.id, name: p.name, project_type: p.projectType, lighting: p.lighting, environment: p.environment,
      }));
    },
  },
  {
    name: "list_models",
    description: "List the Kie.ai image models with price per image at 1K/2K/4K/8K, in credits and USD.",
    inputSchema: { type: "object", properties: {} },
    async run() {
      return KIE_MODELS.map((m) => ({
        id: m.id, name: m.label, family: m.family, note: m.note, default: m.id === DEFAULT_KIE_MODEL,
        ratios: m.ratios,
        price: Object.fromEntries(m.resolutions.map((r) => [r, money(creditsFor(m, r))])),
      }));
    },
  },
  {
    name: "compose_prompt",
    description: "Build the render prompt for a look (preset_id) plus optional notes. Free: no Kie credits are used.",
    inputSchema: {
      type: "object",
      properties: {
        preset_id: { type: "string" }, notes: { type: "string" }, avoid: { type: "string" },
        look: { type: "string", enum: ["photo", "cgi"] },
      },
      required: ["preset_id"],
    },
    async run(a) {
      return { prompt: composePrompt(a, true) };
    },
  },
  {
    name: "estimate_cost",
    description: "Price of one render for a model and resolution, in credits and USD. Free.",
    inputSchema: {
      type: "object",
      properties: { model: { type: "string" }, resolution: { type: "string", enum: ["1K", "2K", "4K", "8K"] }, count: { type: "number" } },
    },
    async run(a) {
      const m = findKieModel(str(a.model, DEFAULT_KIE_MODEL));
      const res = resolutionFor(m, str(a.resolution, "2K") as KieResolution);
      const one = creditsFor(m, res);
      const n = Math.max(1, Math.floor(Number(a.count) || 1));
      return { model: m.id, resolution: res, each: money(one), total: one === null ? "price on kie.ai" : money(one * n) };
    },
  },
  {
    name: "check_credits",
    description: "Credits left on the Kie.ai key (credits and USD). Free.",
    inputSchema: { type: "object", properties: {} },
    async run(_a, env) {
      const k = new KieProvider(env.key, DEFAULT_KIE_MODEL, "2K", env.transport);
      return { balance: await k.test() };
    },
  },
  {
    name: "render",
    description:
      "Render an image on Kie.ai. SPENDS CREDITS. Without confirm: true it only returns the price and does nothing else. " +
      "Give a look (preset_id) or your own prompt; add image_path (png/jpg of a SketchUp view, CAD export or sketch) to render from it. " +
      "The result is saved to disk and the file path is returned.",
    inputSchema: {
      type: "object",
      properties: {
        preset_id: { type: "string" }, prompt: { type: "string" }, notes: { type: "string" }, avoid: { type: "string" },
        image_path: { type: "string" }, model: { type: "string" },
        resolution: { type: "string", enum: ["1K", "2K", "4K", "8K"] },
        aspect_ratio: { type: "string" }, look: { type: "string", enum: ["photo", "cgi"] },
        confirm: { type: "boolean", description: "Must be true to spend credits." },
      },
    },
    async run(a, env) {
      if (!str(a.preset_id) && !str(a.prompt)) throw new Error("Give preset_id or prompt.");
      const m = findKieModel(str(a.model, DEFAULT_KIE_MODEL));
      const res = resolutionFor(m, str(a.resolution, "2K") as KieResolution);
      const image = loadImage(a);
      const prompt = composePrompt(a, !!image);
      const price = money(creditsFor(m, res));
      if (a.confirm !== true) {
        return { spent: false, model: m.id, resolution: res, cost: price, prompt, next: "Ask the user, then call render again with confirm: true." };
      }
      if (!env.key) throw new Error("Set the KIE_API_KEY environment variable for this server.");
      const k = new KieProvider(env.key, m.id, res, env.transport);
      const out = await k.render({ prompt, images: image ? [image] : [], aspectRatio: str(a.aspect_ratio) || undefined });
      mkdirSync(env.outDir, { recursive: true });
      const ext = out.image.mimeType.includes("jpeg") ? "jpg" : "png";
      const file = join(env.outDir, `render_${Date.now().toString(36)}.${ext}`);
      writeFileSync(file, Buffer.from(out.image.data, "base64"));
      return { spent: true, cost: price, file, name: basename(file), model: m.id, resolution: res };
    },
  },
];

type Msg = { jsonrpc: "2.0"; id?: number | string; method: string; params?: Record<string, any> };

export async function handle(msg: Msg, env: McpEnv): Promise<unknown | null> {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
  if (msg.id === undefined) return null; // notification, no answer
  switch (msg.method) {
    case "initialize":
      return reply({
        protocolVersion: msg.params?.protocolVersion ?? "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "david-render-studio", version: "0.1.0" },
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(-32602, `Unknown tool ${msg.params?.name}`);
      try {
        const out = await tool.run(msg.params?.arguments ?? {}, env);
        return reply({ content: [{ type: "text", text: JSON.stringify(out, null, 2) }] });
      } catch (e) {
        return reply({ isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] });
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}
