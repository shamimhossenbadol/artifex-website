// ADR-020 / ADR-110 guard: every exported service function that calls a "use cache" loader must
// await connection() first. Without it the loader runs during `next build` against CI's test
// database and that result ships in the bundle (approved reviews missing from the homepage).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/server/services");

/** Top-level function bodies by name (functions start at column 0, so split on that). */
function functions(
  source: string,
): Map<string, { cached: boolean; exported: boolean; body: string }> {
  const out = new Map<string, { cached: boolean; exported: boolean; body: string }>();
  const parts = source.split(/\n(?=(?:export )?async function )/);
  for (const part of parts) {
    const m = /^(export )?async function (\w+)/.exec(part);
    if (!m) continue;
    out.set(m[2]!, { exported: Boolean(m[1]), cached: part.includes('"use cache"'), body: part });
  }
  return out;
}

describe("request-time service wrappers (ADR-020)", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".ts"));

  for (const file of files) {
    const source = readFileSync(join(DIR, file), "utf8");
    if (!source.includes('"use cache"')) continue;
    const fns = functions(source);
    const loaders = [...fns].filter(([, f]) => f.cached).map(([name]) => name);

    it(`${file}: exported callers of cached loaders await connection()`, () => {
      const missing = [...fns]
        .filter(([, f]) => f.exported && !f.cached)
        .filter(([, f]) => loaders.some((l) => new RegExp(`\\b${l}\\(`).test(f.body)))
        .filter(([, f]) => !f.body.includes("await connection()"))
        .map(([name]) => name);
      expect(missing).toEqual([]);
    });
  }
});
