// Builds David Render Studio v2 (app/) into dist/web/next/, next to v1.
// v1 (web/) is built by build.mjs and stays at the site root until the swap.
// Run after build.mjs: that script clears dist/web first.
import * as esbuild from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

// Keep v2's list of card pictures in step with web/public/previews (styles and env-* pictures).
{
  const file = "app/src/core/preview-files.ts";
  const dir = "web/public/previews";
  const ids = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort() : [];
  const src = readFileSync(file, "utf8");
  const next = src.replace(/const IDS: string\[\] = \[[^\]]*\];/, `const IDS: string[] = ${JSON.stringify(ids)};`);
  if (next !== src) writeFileSync(file, next);
}

const serve = process.argv.includes("--serve");
// Where the app is served from, relative to the site root. "next" during the beta.
const base = process.env.DRS_BASE ?? "next";
const outdir = base ? `dist/web/${base}` : "dist/web";
// Template previews live once, in v1's folder at the site root.
const previewBase = base ? "../previews/" : "previews/";

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
cpSync("app/public", outdir, { recursive: true });

const options = {
  entryPoints: ["app/src/main.tsx"],
  bundle: true,
  // ES modules + splitting: Advanced, Sun and other screens load only when opened.
  format: "esm",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  target: ["chrome90", "safari15"],
  outdir,
  entryNames: "app",
  jsx: "automatic",
  define: {
    __PREVIEW_BASE__: JSON.stringify(previewBase),
    "process.env.NODE_ENV": JSON.stringify(serve ? "development" : "production"),
  },
  sourcemap: serve,
  minify: !serve,
  logLevel: "info",
};

if (serve) {
  cpSync("web/public/previews", "dist/web/previews", { recursive: true });
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: "dist/web", port: 5174 });
  console.log(`Open http://localhost:${port}/${base}/`);
} else {
  await esbuild.build(options);
  // A new file name per build, so a deploy shows up straight away instead of after the browser's cache runs out.
  const stamp = Date.now().toString(36);
  const page = `${outdir}/index.html`;
  writeFileSync(page, readFileSync(page, "utf8").replace('href="app.css"', `href="app.css?v=${stamp}"`).replace('src="app.js"', `src="app.js?v=${stamp}"`));
  // Offline copy: the service worker's cache name changes with every build.
  writeFileSync(`${outdir}/sw.js`, readFileSync(`${outdir}/sw.js`, "utf8").replace("__BUILD__", stamp));
  console.log(`Built v2 into ${outdir}`);
}
