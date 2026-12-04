import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { subsetFace } from "../fonts/faces.ts";
import { HARFBUZZ_SHA256, wasmProblem } from "../fonts/harfbuzz-wasm.ts";
import { ELLIPSIS, FALLBACK_EM, fit, graphemes, runs, width } from "./measure.ts";
import { loadShaper, type Shaper } from "./shape.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const shaperFor = async (family: string, weight: number, text: string, opticalSize?: number) =>
  loadShaper(
    (await subsetFace({ family, weight, ...(opticalSize === undefined ? {} : { opticalSize }) }, text, FONTS)).bytes,
  );

const SAMPLE = "Tallied 1,284 commits";

describe("shaping", () => {
  // What headless Chromium drew for SAMPLE at 32px, each face embedded as these same subsets (getComputedTextLength,
  // which Chromium rounds to 0.1 px), measured on 2026-12-04.
  const CHROMIUM: [family: string, weight: number, px: number][] = [
    ["IBM Plex Sans", 700, 331.4],
    ["Bricolage Grotesque", 700, 323.4],
    ["VT323", 400, 268.8],
    ["Geist Mono", 500, 403.2],
    ["Orbitron", 700, 383.5],
    ["Atkinson Hyperlegible Next", 600, 323.2],
  ];
  for (const [family, weight, px] of CHROMIUM) {
    test(`${family} ${weight} measures as Chromium drew it`, async () => {
      const shaper = await shaperFor(family, weight, SAMPLE, 32);
      expect(Math.abs(width(SAMPLE, [shaper], 32) - px)).toBeLessThanOrEqual(0.06);
      shaper.dispose();
    });
  }

  test("applies the face's kerning", async () => {
    const plex = await shaperFor("IBM Plex Sans", 700, "Ta");
    expect(plex.shape("Ta").em).toBeLessThan(plex.shape("T").em + plex.shape("a").em);
    plex.dispose();
  });

  test("reports which characters the face covers, and when a glyph is missing", async () => {
    const geist = await shaperFor("Geist", 400, "ab");
    expect(geist.covers("a".codePointAt(0) ?? 0)).toBe(true);
    expect(geist.covers("z".codePointAt(0) ?? 0)).toBe(false);
    expect(geist.shape("ab").missing).toBe(false);
    expect(geist.shape("az").missing).toBe(true);
    expect(geist.shape("")).toEqual({ em: 0, missing: false });
    geist.dispose();
  });

  test("refuses bytes that aren't a font, and a shaper used after dispose", async () => {
    await expect(loadShaper(new Uint8Array(32))).rejects.toThrow("aren't a TrueType or OpenType font");
    const geist = await shaperFor("Geist", 400, "a");
    geist.dispose();
    geist.dispose();
    expect(() => geist.shape("a")).toThrow("disposed");
  });

  test("the shaper's wasm is the pinned one", () => {
    const bytes = readFileSync(fileURLToPath(import.meta.resolve("harfbuzzjs/dist/harfbuzz.wasm")));
    expect(wasmProblem(bytes, HARFBUZZ_SHA256["harfbuzz.wasm"], "harfbuzz.wasm")).toBeUndefined();
  });
});

describe("measuring across faces", () => {
  let orbitron: Shaper;
  let geist: Shaper;
  beforeAll(async () => {
    // Orbitron has no "·"; Geist does.
    orbitron = await shaperFor("Orbitron", 700, `ab·${ELLIPSIS} `);
    geist = await shaperFor("Geist", 400, `ab·${ELLIPSIS} é`);
  });
  afterAll(() => {
    orbitron.dispose();
    geist.dispose();
  });

  test("a character the first face lacks is drawn by the next face that has it", () => {
    expect(runs("a·b", [orbitron, geist]).map((r) => [r.text, r.face])).toEqual([
      ["a", 0],
      ["·", 1],
      ["b", 0],
    ]);
  });

  test("a grapheme no face covers counts as FALLBACK_EM, once per grapheme however many code points it has", () => {
    const family = "👨‍👩‍👧";
    expect([...family].length).toBe(5);
    expect(runs(`漢${family}`, [orbitron, geist])).toEqual([
      { text: `漢${family}`, face: undefined, em: 2 * FALLBACK_EM },
    ]);
    expect(width("漢", [], 10)).toBe(FALLBACK_EM * 10);
  });

  test("width is the sum of the runs at the size", () => {
    const sum = runs("ab·ab", [orbitron, geist]).reduce((total, r) => total + r.em, 0);
    expect(width("ab·ab", [orbitron, geist], 20)).toBeCloseTo(sum * 20, 9);
  });
});

describe("fitting", () => {
  let geist: Shaper;
  beforeAll(async () => {
    geist = await shaperFor("Geist", 400, `abcdefgh é${ELLIPSIS}`);
  });
  afterAll(() => geist.dispose());

  test("text that fits is kept whole", () => {
    const fitted = fit("abc", [geist], 16, 1000);
    expect(fitted).toEqual({ text: "abc", cut: false, width: width("abc", [geist], 16) });
  });

  test("text that doesn't fit is cut with … and fits, as the longest prefix that does", () => {
    const max = width("abcd…", [geist], 16) + 0.01;
    const fitted = fit("abcdefgh", [geist], 16, max);
    expect(fitted.text).toBe("abcd…");
    expect(fitted.cut).toBe(true);
    expect(fitted.width).toBeLessThanOrEqual(max);
    expect(width("abcde…", [geist], 16)).toBeGreaterThan(max);
  });

  test("spaces before the … are dropped", () => {
    const max = width("abc …", [geist], 16) - 0.01;
    expect(fit("abc defgh", [geist], 16, max).text).toBe("abc…");
  });

  test("never splits a grapheme: accents, emoji sequences and flags stay whole", () => {
    // Each text's graphemes, written out here rather than computed, so the check doesn't trust graphemes().
    const cases: string[][] = [
      ["e\u0301", "e\u0301", "e\u0301", "e\u0301"],
      ["👨‍👩‍👧", "👨‍👩‍👧", "👨‍👩‍👧"],
      ["🇯🇵", "🇯🇵", "🇯🇵"],
    ];
    for (const parts of cases) {
      const text = parts.join("");
      expect(graphemes(text)).toEqual(parts);
      for (let max = 1; max < width(text, [geist], 16); max += 3) {
        const kept = fit(text, [geist], 16, max).text.replace(ELLIPSIS, "");
        const whole = parts.map((_, n) => parts.slice(0, n).join(""));
        expect(whole).toContain(kept);
      }
    }
  });

  test("gives just … when nothing else fits, and nothing when not even … fits", () => {
    const ellipsis = width(ELLIPSIS, [geist], 16);
    expect(fit("abcdefgh", [geist], 16, ellipsis + 0.01)).toEqual({ text: ELLIPSIS, cut: true, width: ellipsis });
    expect(fit("abcdefgh", [geist], 16, ellipsis - 0.01)).toEqual({ text: "", cut: true, width: 0 });
  });
});

describe("in a bundle", () => {
  test("one bundled file shapes under Node with nothing beside it, and matches the result here", async () => {
    const node = Bun.which("node");
    if (node === null) throw new Error("Node isn't installed, so the bundle can't be checked");
    const dir = mkdtempSync(join(tmpdir(), "tallied-text-"));
    try {
      const entry = join(dir, "entry.ts");
      const faces = JSON.stringify(fileURLToPath(new URL("../fonts/faces.ts", import.meta.url)));
      const measure = JSON.stringify(fileURLToPath(new URL("./measure.ts", import.meta.url)));
      const shape = JSON.stringify(fileURLToPath(new URL("./shape.ts", import.meta.url)));
      writeFileSync(
        entry,
        `import { subsetFace } from ${faces};
import { width } from ${measure};
import { loadShaper } from ${shape};
const face = await subsetFace({ family: "IBM Plex Sans", weight: 700 }, ${JSON.stringify(SAMPLE)}, new URL(process.argv[2]));
console.log(width(${JSON.stringify(SAMPLE)}, [await loadShaper(face.bytes)], 32));`,
      );
      const built = await Bun.build({
        entrypoints: [entry],
        target: "node",
        format: "esm",
        outdir: join(dir, "out"),
        naming: "index.js",
      });
      expect(built.success).toBe(true);
      expect(readdirSync(join(dir, "out"))).toEqual(["index.js"]);
      const run = Bun.spawnSync([node, "index.js", FONTS.href], { cwd: join(dir, "out"), timeout: 20_000 });
      expect(run.stderr.toString()).toBe("");
      expect(run.exitCode).toBe(0);
      const here = await shaperFor("IBM Plex Sans", 700, SAMPLE);
      expect(Number(run.stdout.toString().trim())).toBe(width(SAMPLE, [here], 32));
      here.dispose();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
