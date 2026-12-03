// Builds the page the app shows, from src/ into web/:
//   src/public/**      copied as is (page shell, fonts, the vision model)
//   src/web/main.ts    bundled to web/app.js and web/app.css
//
//   npm run build
//
// Nothing in web/ is edited by hand.
import { build } from "esbuild";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "web");
const started = Date.now();

await fs.rm(site, { recursive: true, force: true });
await fs.mkdir(site, { recursive: true });
await fs.cp(path.join(root, "src", "public"), site, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: { app: path.join(root, "src", "web", "main.ts") },
  bundle: true,
  format: "esm",
  platform: "browser",
  mainFields: ["browser", "module", "main"],
  target: ["chrome130"],
  outdir: site,
  minify: !process.argv.includes("--debug"),
  sourcemap: process.argv.includes("--debug") ? "inline" : false,
  legalComments: "none",
  logLevel: "warning",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

let bytes = 0;
for (const entry of await fs.readdir(site, { recursive: true, withFileTypes: true }))
  if (entry.isFile()) bytes += (await fs.stat(path.join(entry.parentPath, entry.name))).size;
console.log(`Cell Field Trip built: ${(bytes / 1e6).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
