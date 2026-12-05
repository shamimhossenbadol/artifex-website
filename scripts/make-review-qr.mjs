// Builds the Google review QR code shown in the salesmen's app (ADR-117) as an SVG path, so the
// app needs no QR library and shows it offline. Run after changing the review link:
//   node scripts/make-review-qr.mjs
// Byte mode, version 3, error correction M (≤ 44 bytes of data). It checks its own output (format
// bits, Reed–Solomon syndromes, decoding the bytes back) and refuses to write a wrong code.
import fs from "node:fs";

const URL_TO_ENCODE = "https://g.page/r/CUifrqHWUSCvEAE/review";
const OUT = "src/components/lead-app/review-qr.ts";

const VERSION = 3;
const SIZE = VERSION * 4 + 17; // 29
const DATA_CODEWORDS = 44; // version 3-M
const ECC_CODEWORDS = 26; // one block
const ECL_BITS = 0; // M
const ALIGN = [6, 22];
const QUIET = 4;

// GF(256) with the QR polynomial 0x11D.
function mul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
function divisor(degree) {
  const r = new Array(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mul(r[j], root);
      if (j + 1 < r.length) r[j] ^= r[j + 1];
    }
    root = mul(root, 0x02);
  }
  return r;
}
function remainder(data, div) {
  const r = new Array(div.length).fill(0);
  for (const b of data) {
    const factor = b ^ r.shift();
    r.push(0);
    div.forEach((c, i) => (r[i] ^= mul(c, factor)));
  }
  return r;
}
const bit = (x, i) => ((x >>> i) & 1) !== 0;

// 1. Data codewords.
const bytes = [...Buffer.from(URL_TO_ENCODE, "utf8")];
const bits = [];
const push = (val, len) => {
  for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
};
push(0b0100, 4);
push(bytes.length, 8);
bytes.forEach((b) => push(b, 8));
const capacity = DATA_CODEWORDS * 8;
if (bits.length > capacity) throw new Error("Link too long for version 3-M");
push(0, Math.min(4, capacity - bits.length));
push(0, (8 - (bits.length % 8)) % 8);
for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
const data = [];
for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
const codewords = [...data, ...remainder(data, divisor(ECC_CODEWORDS))];

// 2. Function patterns.
const blank = () => Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
let modules = blank();
const isFunction = blank();
const setFn = (x, y, dark) => {
  modules[y][x] = dark;
  isFunction[y][x] = true;
};
for (let i = 0; i < SIZE; i++) {
  setFn(6, i, i % 2 === 0);
  setFn(i, 6, i % 2 === 0);
}
for (const [cx, cy] of [
  [3, 3],
  [SIZE - 4, 3],
  [3, SIZE - 4],
]) {
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) setFn(x, y, d !== 2 && d !== 4);
    }
}
for (const ax of ALIGN)
  for (const ay of ALIGN) {
    if ((ax === 6 && ay === 6) || (ax === 6 && ay === SIZE - 7) || (ax === SIZE - 7 && ay === 6))
      continue;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
function formatBits(mask) {
  const d = (ECL_BITS << 3) | mask;
  let rem = d;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((d << 10) | rem) ^ 0x5412;
}
function drawFormat(mask) {
  const b = formatBits(mask);
  for (let i = 0; i <= 5; i++) setFn(8, i, bit(b, i));
  setFn(8, 7, bit(b, 6));
  setFn(8, 8, bit(b, 7));
  setFn(7, 8, bit(b, 8));
  for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(b, i));
  for (let i = 0; i < 8; i++) setFn(SIZE - 1 - i, 8, bit(b, i));
  for (let i = 8; i < 15; i++) setFn(8, SIZE - 15 + i, bit(b, i));
  setFn(8, SIZE - 8, true);
}
drawFormat(0);

// 3. Codewords in the zigzag order.
function* dataCells() {
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < SIZE; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? SIZE - 1 - vert : vert;
        if (!isFunction[y][x]) yield [x, y];
      }
  }
}
{
  let i = 0;
  for (const [x, y] of dataCells()) {
    if (i < codewords.length * 8) modules[y][x] = bit(codewords[i >>> 3], 7 - (i & 7));
    i++;
  }
}

// 4. Masks: pick the one with the lowest penalty.
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
function applyMask(m, grid) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (!isFunction[y][x] && MASKS[m](x, y)) grid[y][x] = !grid[y][x];
}
function penalty(g) {
  let p = 0;
  const line = (get) => {
    for (let a = 0; a < SIZE; a++) {
      let run = 1;
      for (let b = 1; b <= SIZE; b++) {
        if (b < SIZE && get(a, b) === get(a, b - 1)) run++;
        else {
          if (run >= 5) p += run - 2;
          run = 1;
        }
      }
      const row = Array.from({ length: SIZE }, (_, b) => (get(a, b) ? "1" : "0")).join("");
      p += 40 * (row.match(/(?=1011101(0000))|(?=(0000)1011101)/g)?.length ?? 0);
    }
  };
  line((a, b) => g[a][b]);
  line((a, b) => g[b][a]);
  for (let y = 0; y + 1 < SIZE; y++)
    for (let x = 0; x + 1 < SIZE; x++) {
      const c = g[y][x];
      if (c === g[y][x + 1] && c === g[y + 1][x] && c === g[y + 1][x + 1]) p += 3;
    }
  const dark = g.flat().filter(Boolean).length;
  p += 10 * Math.floor(Math.abs(dark * 20 - SIZE * SIZE * 10) / (SIZE * SIZE));
  return p;
}
const base = modules;
let best = null;
for (let m = 0; m < 8; m++) {
  modules = base.map((r) => [...r]);
  applyMask(m, modules);
  drawFormat(m);
  const p = penalty(modules);
  if (!best || p < best.p) best = { m, p, grid: modules };
}
modules = best.grid;

// 5. Self-check: read it back like a scanner would.
{
  let f = 0;
  for (let i = 0; i <= 5; i++) f |= (modules[i][8] ? 1 : 0) << i;
  f |= (modules[7][8] ? 1 : 0) << 6;
  f |= (modules[8][8] ? 1 : 0) << 7;
  f |= (modules[8][7] ? 1 : 0) << 8;
  for (let i = 9; i < 15; i++) f |= (modules[8][14 - i] ? 1 : 0) << i;
  let f2 = 0;
  for (let i = 0; i < 8; i++) f2 |= (modules[8][SIZE - 1 - i] ? 1 : 0) << i;
  for (let i = 8; i < 15; i++) f2 |= (modules[SIZE - 15 + i][8] ? 1 : 0) << i;
  const mask = [...Array(8).keys()].find((m) => formatBits(m) === f);
  if (mask === undefined || f !== f2) throw new Error("Format bits don't read back");
  const g = modules.map((r) => [...r]);
  applyMask(mask, g);
  const read = [];
  let i = 0;
  for (const [x, y] of dataCells()) {
    if (i < codewords.length * 8) {
      if (i % 8 === 0) read.push(0);
      read[read.length - 1] |= (g[y][x] ? 1 : 0) << (7 - (i % 8));
    }
    i++;
  }
  // Syndromes: the codeword polynomial must vanish at α^0 … α^25.
  let alpha = 1;
  for (let k = 0; k < ECC_CODEWORDS; k++) {
    let s = 0;
    for (const c of read) s = mul(s, alpha) ^ c;
    if (s !== 0) throw new Error("Reed–Solomon check failed");
    alpha = mul(alpha, 2);
  }
  const rb = read
    .slice(0, DATA_CODEWORDS)
    .map((b) => b.toString(2).padStart(8, "0"))
    .join("");
  if (rb.slice(0, 4) !== "0100") throw new Error("Mode doesn't read back");
  const n = parseInt(rb.slice(4, 12), 2);
  const text = Buffer.from(
    Array.from({ length: n }, (_, k) => parseInt(rb.slice(12 + k * 8, 20 + k * 8), 2)),
  ).toString("utf8");
  if (text !== URL_TO_ENCODE) throw new Error("Decoded " + text);
}

// 6. SVG path, one run of dark modules per segment, with a quiet zone.
let path = "";
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    if (!modules[y][x] || (x > 0 && modules[y][x - 1])) continue;
    let w = 1;
    while (x + w < SIZE && modules[y][x + w]) w++;
    path += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`;
  }
}
fs.writeFileSync(
  OUT,
  `// Generated by scripts/make-review-qr.mjs (ADR-117). Do not edit: change the link there and rerun.
export const REVIEW_URL = ${JSON.stringify(URL_TO_ENCODE)};
export const REVIEW_QR_SIZE = ${SIZE + QUIET * 2};
export const REVIEW_QR_PATH =
  ${JSON.stringify(path)};
`,
);
console.log(`ok: mask ${best.m}, ${path.length} chars`);
console.log(modules.map((r) => r.map((c) => (c ? "██" : "  ")).join("")).join("\n"));
