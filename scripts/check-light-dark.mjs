// Runs after `vite build`. Browsers before Chrome 123 / Safari 17.5 do not know light-dark(), and a colour token written with
// it would come out empty. The build (Lightning CSS) rewrites each one into a pair of custom-property switches any browser with
// variables understands; this checks that still happened, so a build change cannot silently drop the fallback.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = new URL("../web/dist/assets/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".css"));
if (files.length === 0) throw new Error("check-light-dark: no built CSS in web/dist/assets");
const css = files.map((f) => readFileSync(join(dir.pathname.replace(/^\/([A-Za-z]:)/, "$1"), f), "utf8")).join("\n");

const problems = [];
if (/light-dark\(/.test(css)) problems.push("light-dark() is still in the built CSS: an old browser would drop those colours");
const pairs = css.match(/--[a-z-]+:var\(--lightningcss-light,[^)]*\)\s*var\(--lightningcss-dark,/g) ?? [];
if (pairs.length < 20) problems.push(`only ${pairs.length} colour tokens carry both a light and a dark value (expected 20 or more)`);
if (!/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{:root\{--lightningcss-light:\s*;--lightningcss-dark:initial/.test(css)) problems.push("no dark switch for the phone's theme");
if (!/:root\[data-theme=dark\]\{--lightningcss-light:\s*;--lightningcss-dark:initial/.test(css)) problems.push("no switch for the pinned dark theme");
if (!/:root\[data-theme=light\]\{--lightningcss-light:initial/.test(css)) problems.push("no switch for the pinned light theme");

if (problems.length) {
  console.error(`light-dark() fallback check failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`light-dark() fallback ok: ${pairs.length} tokens carry both themes`);
