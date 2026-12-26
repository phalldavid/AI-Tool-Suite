// Starts the MCP server on stdin/stdout. Run: node dist/mcp/david-render-mcp.mjs
import { createInterface } from "node:readline";
import { handle } from "./server";
import type { KieTransport } from "../app/src/core/providers/kie";

const transport: KieTransport = {
  async json(method, url, key, body) {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let parsed: unknown = null;
    try { parsed = await res.json(); } catch { /* not JSON */ }
    return { status: res.status, body: parsed };
  },
  async image(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download the render (error ${res.status}).`);
    const buf = Buffer.from(await res.arrayBuffer());
    return { mimeType: res.headers.get("content-type") ?? "image/png", data: buf.toString("base64") };
  },
};

const env = { key: process.env.KIE_API_KEY ?? "", outDir: process.env.DRS_OUT_DIR ?? "./drs-renders", transport };

createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  try {
    const out = await handle(JSON.parse(line), env);
    if (out) process.stdout.write(JSON.stringify(out) + "\n");
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
  }
});
