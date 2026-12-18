// Generates Alfred's icons without any image library: one still frame of the thinking orb (the same engine and dark tint the app
// draws) on a flat near-black navy. Dots are drawn a little bolder than in the app so they hold up at home-screen size.
// Run when the orb changes: node scripts/make-icons.mjs   (outputs are committed in web/public)
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { MODE_FRAMES, resolvePreset } from "../web/src/vendor/thinking-orbs/engine.js";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

const NAVY = [11, 16, 32];
/** The orb's dark-theme tint (web/src/components/Orb.tsx, ORB_TINTS.dark). */
const NEAR = [190, 215, 255];
const FAR = [120, 118, 255];
const FLOOR = 0.12;
/** Dots are drawn a little more opaque than in the app: a small icon has no room for faint ones. */
const BRIGHTEN = Number(process.env.ICON_BRIGHT ?? 1.5);

/** The globe frame: the engine's "working" frame scatters its dots at icon size, while the globe stays a clean dotted sphere. */
const STATE = process.env.ICON_STATE ?? "searching";
/** The instant of the animation used for the still: chosen by eye for an even, round spread of dots. */
const SECONDS = Number(process.env.ICON_T ?? 1);

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** The dots of one frame, back to front, each with its colour and opacity, in a 0..1 square with the orb centred. */
function orbDots(preset, tSeconds) {
  const { mode, speed, opts } = resolvePreset(STATE, preset);
  const frame = MODE_FRAMES[mode](64, tSeconds * speed, opts);
  return [...frame.dots]
    .sort((a, b) => a.z - b.z)
    .map((d) => {
      const v = 1 - clamp(d.white);
      const depth = clamp((d.z + 1) / 2);
      return { x: d.x / 64, y: d.y / 64, r: d.r / 64, rgb: mix(FAR, NEAR, depth), a: Math.min(1, BRIGHTEN * (d.a ?? 1) * (FLOOR + (1 - FLOOR) * v)) };
    });
}

/** `orbFraction`: how much of the icon the orb spans. `grow`: how much fatter the dots are than in the app. */
function pixels(size, { orbFraction, grow, preset }) {
  const buf = new Float64Array(size * size * 3);
  for (let i = 0; i < size * size; i++) buf.set(NAVY, i * 3);
  for (const d of orbDots(preset, SECONDS)) {
    const cx = (0.5 + (d.x - 0.5) * orbFraction) * size;
    const cy = (0.5 + (d.y - 0.5) * orbFraction) * size;
    const r = d.r * grow * orbFraction * size;
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const x1 = Math.min(size - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1));
    const y1 = Math.min(size - 1, Math.ceil(cy + r + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cover = clamp(r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5) * d.a;
        if (cover <= 0) continue;
        const i = (y * size + x) * 3;
        for (let k = 0; k < 3; k++) buf[i + k] += (d.rgb[k] - buf[i + k]) * cover;
      }
    }
  }
  return buf;
}

function png(size, options) {
  const buf = pixels(size, options);
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) for (let k = 0; k < 3; k++) row[1 + x * 3 + k] = Math.round(clamp(buf[(y * size + x) * 3 + k], 0, 255));
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// The orb spans 0.7 of the icon: inside the 80% safe circle a maskable icon needs, and clear of the corners iOS rounds off.
const HOME = { orbFraction: Number(process.env.ICON_FRAC ?? 0.7), grow: Number(process.env.ICON_GROW ?? 1.35), preset: 64 };
// A browser tab is tiny, so the orb fills more of it and the dots are bolder still.
const TAB = { orbFraction: 0.88, grow: Number(process.env.ICON_TABGROW ?? 1.9), preset: 20 };

mkdirSync("web/public", { recursive: true });
for (const [name, size, options] of [
  ["icon-192.png", 192, HOME],
  ["icon-512.png", 512, HOME], // also the Telegram bot's profile picture
  ["apple-touch-icon.png", 180, HOME],
  ["favicon-32.png", 32, TAB],
]) {
  writeFileSync(`web/public/${name}`, png(size, options));
  console.log(`wrote web/public/${name}`);
}

// The browser-tab icon is vector so it stays crisp at any size: the orb on a rounded navy square.
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const circles = orbDots(TAB.preset, SECONDS)
  .map((d) => {
    const cx = (0.5 + (d.x - 0.5) * TAB.orbFraction) * 64;
    const cy = (0.5 + (d.y - 0.5) * TAB.orbFraction) * 64;
    return `  <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(d.r * TAB.grow * TAB.orbFraction * 64).toFixed(2)}" fill="${hex(d.rgb)}" fill-opacity="${d.a.toFixed(2)}"/>`;
  })
  .join("\n");
writeFileSync(
  "web/public/favicon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${hex(NAVY)}"/>
${circles}
</svg>
`,
);
console.log("wrote web/public/favicon.svg");
