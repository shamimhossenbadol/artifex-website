// A small QR code encoder (ADR-125), ported from scripts/make-review-qr.mjs (ADR-117) so the server
// can draw the one-time review links the salesmen's app shows. Byte mode, single-block versions
// only (1–5 at error correction L, 1–3 at M): up to 106 bytes, plenty for a link. No dependency.
// The output is an SVG path of dark modules, with a 4-module quiet zone, like review-qr.ts.

export type QrLevel = "L" | "M";

type Spec = { data: number; ecc: number; align: number[] };

/** Data and error-correction codewords per version (one block each), and alignment centres. */
const SPECS: Record<QrLevel, Spec[]> = {
  L: [
    { data: 19, ecc: 7, align: [] },
    { data: 34, ecc: 10, align: [6, 18] },
    { data: 55, ecc: 15, align: [6, 22] },
    { data: 80, ecc: 20, align: [6, 26] },
    { data: 108, ecc: 26, align: [6, 30] },
  ],
  M: [
    { data: 16, ecc: 10, align: [] },
    { data: 28, ecc: 16, align: [6, 18] },
    { data: 44, ecc: 26, align: [6, 22] },
  ],
};
const LEVEL_BITS: Record<QrLevel, number> = { L: 1, M: 0 };
export const QR_QUIET = 4;

// GF(256) with the QR polynomial 0x11D.
export function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function divisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0);
  r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = gfMul(r[j]!, root);
      if (j + 1 < r.length) r[j]! ^= r[j + 1]!;
    }
    root = gfMul(root, 0x02);
  }
  return r;
}

function remainder(data: number[], div: number[]): number[] {
  const r = new Array<number>(div.length).fill(0);
  for (const b of data) {
    const factor = b ^ r.shift()!;
    r.push(0);
    div.forEach((c, i) => (r[i]! ^= gfMul(c, factor)));
  }
  return r;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

export function formatBits(level: QrLevel, mask: number): number {
  const d = (LEVEL_BITS[level] << 3) | mask;
  let rem = d;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((d << 10) | rem) ^ 0x5412;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

export type QrLayout = {
  version: number;
  size: number;
  level: QrLevel;
  spec: Spec;
  /** Cells that hold finder, timing, alignment or format modules. */
  isFunction: boolean[][];
};

/** The fixed layout of a version: which cells are function patterns. */
export function qrLayout(version: number, level: QrLevel): QrLayout {
  const spec = SPECS[level][version - 1];
  if (!spec) throw new Error(`QR version ${version}-${level} isn't supported`);
  const size = version * 4 + 17;
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const mark = (x: number, y: number) => {
    if (x >= 0 && x < size && y >= 0 && y < size) isFunction[y]![x] = true;
  };
  for (let i = 0; i < size; i++) {
    mark(6, i);
    mark(i, 6);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) mark(cx + dx, cy + dy);
  }
  for (const ax of spec.align)
    for (const ay of spec.align) {
      if (isAlignSkipped(ax, ay, size)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(ax + dx, ay + dy);
    }
  for (let i = 0; i <= 8; i++) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i++) {
    mark(size - 1 - i, 8);
    mark(8, size - 1 - i);
  }
  return { version, size, level, spec, isFunction };
}

function isAlignSkipped(ax: number, ay: number, size: number): boolean {
  return (ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6);
}

/** Data cells in the zigzag order, bottom-right first. */
export function* qrDataCells(layout: QrLayout): Generator<[number, number]> {
  const { size, isFunction } = layout;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y]![x]) yield [x, y];
      }
  }
}

function drawFunctions(layout: QrLayout, grid: boolean[][], mask: number): void {
  const { size, spec, level } = layout;
  const set = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) grid[y]![x] = dark;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  }
  for (const ax of spec.align)
    for (const ay of spec.align) {
      if (isAlignSkipped(ax, ay, size)) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  const b = formatBits(level, mask);
  for (let i = 0; i <= 5; i++) set(8, i, bit(b, i));
  set(8, 7, bit(b, 6));
  set(8, 8, bit(b, 7));
  set(7, 8, bit(b, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(b, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(b, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(b, i));
  set(8, size - 8, true);
}

export function applyQrMask(layout: QrLayout, grid: boolean[][], mask: number): void {
  const test = MASKS[mask]!;
  for (let y = 0; y < layout.size; y++)
    for (let x = 0; x < layout.size; x++)
      if (!layout.isFunction[y]![x] && test(x, y)) grid[y]![x] = !grid[y]![x];
}

function penalty(g: boolean[][]): number {
  const size = g.length;
  let p = 0;
  const line = (get: (a: number, b: number) => boolean) => {
    for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(a, b) === get(a, b - 1)) run++;
        else {
          if (run >= 5) p += run - 2;
          run = 1;
        }
      }
      const row = Array.from({ length: size }, (_, b) => (get(a, b) ? "1" : "0")).join("");
      p += 40 * (row.match(/(?=1011101(0000))|(?=(0000)1011101)/g)?.length ?? 0);
    }
  };
  line((a, b) => g[a]![b]!);
  line((a, b) => g[b]![a]!);
  for (let y = 0; y + 1 < size; y++)
    for (let x = 0; x + 1 < size; x++) {
      const c = g[y]![x];
      if (c === g[y]![x + 1] && c === g[y + 1]![x] && c === g[y + 1]![x + 1]) p += 3;
    }
  const dark = g.flat().filter(Boolean).length;
  p += 10 * Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
  return p;
}

export type QrCode = { version: number; level: QrLevel; mask: number; modules: boolean[][] };

/** Encodes `text` (UTF-8, byte mode) in the smallest supported version at `level`. */
export function encodeQr(text: string, level: QrLevel = "L"): QrCode {
  const bytes = [...new TextEncoder().encode(text)];
  const version = SPECS[level].findIndex((s) => 12 + bytes.length * 8 <= s.data * 8) + 1;
  if (version === 0) throw new Error("Text too long for a QR code here");
  const layout = qrLayout(version, level);
  const { spec, size } = layout;

  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));
  const capacity = spec.data * 8;
  push(0, Math.min(4, capacity - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  const codewords = [...data, ...remainder(data, divisor(spec.ecc))];

  const base = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  let i = 0;
  for (const [x, y] of qrDataCells(layout)) {
    if (i < codewords.length * 8) base[y]![x] = bit(codewords[i >>> 3]!, 7 - (i & 7));
    i++;
  }

  let best: { mask: number; p: number; grid: boolean[][] } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const grid = base.map((r) => [...r]);
    applyQrMask(layout, grid, mask);
    drawFunctions(layout, grid, mask);
    const p = penalty(grid);
    if (!best || p < best.p) best = { mask, p, grid };
  }
  return { version, level, mask: best!.mask, modules: best!.grid };
}

/** The code as one SVG path (one rectangle per run of dark modules) and its viewBox size. */
export function qrSvgPath(text: string, level: QrLevel = "L"): { size: number; path: string } {
  const { modules } = encodeQr(text, level);
  const size = modules.length;
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!modules[y]![x] || (x > 0 && modules[y]![x - 1])) continue;
      let w = 1;
      while (x + w < size && modules[y]![x + w]) w++;
      path += `M${x + QR_QUIET} ${y + QR_QUIET}h${w}v1h-${w}z`;
    }
  }
  return { size: size + QR_QUIET * 2, path };
}
