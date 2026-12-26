// Bundles the MCP server into one file: dist/mcp/david-render-mcp.mjs. Run `npm run mcp:build`.
import { build } from "esbuild";
await build({
  entryPoints: ["mcp/main.ts"], bundle: true, platform: "node", format: "esm", target: "node22",
  outfile: "dist/mcp/david-render-mcp.mjs", logLevel: "warning",
  define: { __PREVIEW_BASE__: '"previews/"' },
});
console.log("Built dist/mcp/david-render-mcp.mjs");
