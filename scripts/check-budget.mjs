// Runs after `vite build`. Size budget for the web app, measured as gzip (what the phone downloads): the entry bundle every
// screen pays for, the stylesheet, and the largest single screen chunk. Raise a number only on purpose, in a commit that says why.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const KB = 1024;
const BUDGET = { entryJs: 125 * KB, css: 22 * KB, anyScreenChunk: 60 * KB };

const dir = new URL("../web/dist/assets/", import.meta.url);
const base = dir.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const sizes = readdirSync(dir)
  .filter((f) => /\.(js|css)$/.test(f))
  .map((f) => ({ f, gz: gzipSync(readFileSync(base + f)).length }));
if (sizes.length === 0) throw new Error("check-budget: no built assets in web/dist/assets");

const entry = sizes.find((s) => /^index-.*\.js$/.test(s.f));
const css = sizes.filter((s) => s.f.endsWith(".css")).reduce((n, s) => n + s.gz, 0);
const chunks = sizes.filter((s) => s.f.endsWith(".js") && s !== entry).sort((a, b) => b.gz - a.gz);
const kb = (n) => `${(n / KB).toFixed(1)} kB`;

console.log(`entry ${kb(entry.gz)} / ${kb(BUDGET.entryJs)}   css ${kb(css)} / ${kb(BUDGET.css)}   largest screen chunk ${chunks[0].f} ${kb(chunks[0].gz)} / ${kb(BUDGET.anyScreenChunk)}`);
const over = [];
if (entry.gz > BUDGET.entryJs) over.push(`entry bundle ${kb(entry.gz)} is over ${kb(BUDGET.entryJs)}`);
if (css > BUDGET.css) over.push(`stylesheet ${kb(css)} is over ${kb(BUDGET.css)}`);
for (const c of chunks) if (c.gz > BUDGET.anyScreenChunk) over.push(`${c.f} ${kb(c.gz)} is over ${kb(BUDGET.anyScreenChunk)}`);
if (over.length) {
  console.error(`size budget failed:\n- ${over.join("\n- ")}`);
  process.exit(1);
}
