import { describe, expect, it } from "vitest";
import { REVIEW_QR_PATH, REVIEW_QR_SIZE, REVIEW_URL } from "@/components/lead-app/review-qr";
import {
  applyQrMask,
  encodeQr,
  formatBits,
  gfMul,
  qrDataCells,
  qrLayout,
  qrSvgPath,
  type QrLevel,
} from "@/lib/qr";
import {
  COUPON_ALPHABET,
  INVITE_TOKEN_PATTERN,
  drawCouponPercent,
  formatCouponCode,
  normalizeCouponCode,
} from "@/lib/review-coupons";

describe("drawCouponPercent (ADR-125 odds)", () => {
  const range = (roll: number) => {
    const seen = new Set<number>();
    drawCouponPercent(roll, (min, max) => {
      for (let v = min; v <= max; v++) seen.add(v);
      return min;
    });
    return [Math.min(...seen), Math.max(...seen)];
  };

  it("gives 1–3 % to rolls 0–79, 3–5 % to 80–94 and 5–10 % to 95–99", () => {
    expect(range(0)).toEqual([1, 3]);
    expect(range(79)).toEqual([1, 3]);
    expect(range(80)).toEqual([3, 5]);
    expect(range(94)).toEqual([3, 5]);
    expect(range(95)).toEqual([5, 10]);
    expect(range(99)).toEqual([5, 10]);
  });

  it("never exceeds 10 % or drops below 1 %", () => {
    for (let roll = 0; roll < 100; roll++) {
      expect(drawCouponPercent(roll, (min) => min)).toBeGreaterThanOrEqual(1);
      expect(drawCouponPercent(roll, (_min, max) => max)).toBeLessThanOrEqual(10);
    }
  });
});

describe("coupon codes", () => {
  it("formats 8 alphabet characters as AFX-XXXX-XXXX", () => {
    expect(formatCouponCode([0, 1, 2, 3, 4, 5, 6, 7])).toBe("AFX-2345-6789");
    expect(formatCouponCode(Array(8).fill(COUPON_ALPHABET.length - 1))).toBe("AFX-ZZZZ-ZZZZ");
    expect(() => formatCouponCode([0, 1])).toThrow();
  });

  it("reads what the owner types", () => {
    expect(normalizeCouponCode("AFX-7KQ2-M9TP")).toBe("AFX-7KQ2-M9TP");
    expect(normalizeCouponCode(" afx 7kq2 m9tp ")).toBe("AFX-7KQ2-M9TP");
    expect(normalizeCouponCode("7kq2-m9tp")).toBe("AFX-7KQ2-M9TP");
    expect(normalizeCouponCode("AFX7KQ2M9TP")).toBe("AFX-7KQ2-M9TP");
  });

  it("refuses anything that can't be a code", () => {
    expect(normalizeCouponCode("")).toBeNull();
    expect(normalizeCouponCode("AFX-7KQ2-M9T")).toBeNull();
    expect(normalizeCouponCode("AFX-7KQ2-M9TO")).toBeNull(); // O isn't in the alphabet
    expect(normalizeCouponCode("AFX-7KQ2-M9T1")).toBeNull();
    expect(normalizeCouponCode("'; DROP TABLE--")).toBeNull();
  });

  it("matches 22-character base64url link tokens only", () => {
    expect(INVITE_TOKEN_PATTERN.test("A".repeat(22))).toBe(true);
    expect(INVITE_TOKEN_PATTERN.test("abc_-DEF123456789012345".slice(0, 22))).toBe(true);
    expect(INVITE_TOKEN_PATTERN.test("A".repeat(21))).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test("A".repeat(23))).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test("A".repeat(21) + "/")).toBe(false);
  });
});

/** Reads a code back like a scanner: format bits, Reed–Solomon syndromes, then the bytes. */
function decode(modules: boolean[][], level: QrLevel): string {
  const size = modules.length;
  const version = (size - 17) / 4;
  const layout = qrLayout(version, level);
  let f = 0;
  for (let i = 0; i <= 5; i++) f |= (modules[i]![8] ? 1 : 0) << i;
  f |= (modules[7]![8] ? 1 : 0) << 6;
  f |= (modules[8]![8] ? 1 : 0) << 7;
  f |= (modules[8]![7] ? 1 : 0) << 8;
  for (let i = 9; i < 15; i++) f |= (modules[8]![14 - i] ? 1 : 0) << i;
  let f2 = 0;
  for (let i = 0; i < 8; i++) f2 |= (modules[8]![size - 1 - i] ? 1 : 0) << i;
  for (let i = 8; i < 15; i++) f2 |= (modules[size - 15 + i]![8] ? 1 : 0) << i;
  expect(f2).toBe(f);
  const mask = [...Array(8).keys()].find((m) => formatBits(level, m) === f);
  expect(mask).toBeDefined();

  const g = modules.map((r) => [...r]);
  applyQrMask(layout, g, mask!);
  const total = layout.spec.data + layout.spec.ecc;
  const read: number[] = [];
  let i = 0;
  for (const [x, y] of qrDataCells(layout)) {
    if (i < total * 8) {
      if (i % 8 === 0) read.push(0);
      read[read.length - 1]! |= (g[y]![x] ? 1 : 0) << (7 - (i % 8));
    }
    i++;
  }
  let alpha = 1;
  for (let k = 0; k < layout.spec.ecc; k++) {
    let s = 0;
    for (const c of read) s = gfMul(s, alpha) ^ c;
    expect(s).toBe(0);
    alpha = gfMul(alpha, 2);
  }
  const bits = read
    .slice(0, layout.spec.data)
    .map((b) => b.toString(2).padStart(8, "0"))
    .join("");
  expect(bits.slice(0, 4)).toBe("0100");
  const n = parseInt(bits.slice(4, 12), 2);
  const bytes = Array.from({ length: n }, (_, k) =>
    parseInt(bits.slice(12 + k * 8, 20 + k * 8), 2),
  );
  return new TextDecoder().decode(new Uint8Array(bytes));
}

describe("QR encoder", () => {
  it("draws exactly the Google review code the script made (ADR-117)", () => {
    const qr = qrSvgPath(REVIEW_URL, "M");
    expect(qr.size).toBe(REVIEW_QR_SIZE);
    expect(qr.path).toBe(REVIEW_QR_PATH);
  });

  it("encodes a one-time review link that reads back", () => {
    const url = "https://artifexfurniturebd.com/review/Ab3_-x9QzLm2Pq7Rt5Uv8w";
    const qr = encodeQr(url);
    expect(qr.version).toBe(4);
    expect(decode(qr.modules, "L")).toBe(url);
  });

  it("picks the smallest version that fits, and refuses text that's too long", () => {
    expect(encodeQr("https://a.b").version).toBe(1);
    expect(decode(encodeQr("x".repeat(100)).modules, "L")).toBe("x".repeat(100));
    expect(() => encodeQr("x".repeat(107))).toThrow();
  });
});
