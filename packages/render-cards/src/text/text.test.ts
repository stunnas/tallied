import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { subsetFace } from "../fonts/faces.ts";
import { wasmProblem } from "../fonts/harfbuzz-wasm.ts";
import { ELLIPSIS, FALLBACK_EM, fit, graphemes, runs, width } from "./measure.ts";
import { fontProblem, loadShaper, MAX_SHAPE_UNITS, type Shaper } from "./shape.ts";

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
    const header = (tables: number, size = 12 + tables * 16) => {
      const bytes = new Uint8Array(size);
      new DataView(bytes.buffer).setUint32(0, 0x00010000);
      new DataView(bytes.buffer).setUint16(4, tables);
      return bytes;
    };
    expect(fontProblem(header(0))).toBe("the font has no head, cmap, hhea, hmtx table");
    expect(fontProblem(header(4, 20))).toBe("the font's table directory runs past its end");
    const pastEnd = header(1);
    new DataView(pastEnd.buffer).setUint32(12 + 12, 1000);
    expect(fontProblem(pastEnd)).toBe("a table runs past the font's end");
    await expect(loadShaper(header(0))).rejects.toThrow("no head, cmap, hhea, hmtx table");
    const geist = await shaperFor("Geist", 400, "a");
    geist.dispose();
    geist.dispose();
    expect(() => geist.shape("a")).toThrow("disposed");
  });

  test("refuses text past MAX_SHAPE_UNITS rather than measure part of it", async () => {
    const geist = await shaperFor("Geist", 400, "a");
    expect(geist.shape("a".repeat(MAX_SHAPE_UNITS)).em).toBeGreaterThan(0);
    expect(() => geist.shape("a".repeat(MAX_SHAPE_UNITS + 1))).toThrow(`over ${MAX_SHAPE_UNITS}`);
    geist.dispose();
  });

  test("grows its memory for large fonts and still measures the same", async () => {
    // Whole font files, several times the wasm's starting memory of 256 KB, force it to grow while shapers are live.
    const whole = [
      "unbounded/Unbounded[wght].ttf",
      "ibmplexsans/IBMPlexSans[wdth,wght].ttf",
      "geist/Geist[wght].ttf",
    ].map((path) => new Uint8Array(readFileSync(new URL(encodeURI(path), FONTS))));
    const shapers = await Promise.all(whole.map((bytes) => loadShaper(bytes)));
    const geistWhole = shapers[2];
    if (geistWhole === undefined) throw new Error("unreachable");
    // Geist's default instance is weight 400, so the whole file measures as the 400 subset does.
    const geistSubset = await shaperFor("Geist", 400, SAMPLE);
    expect(width(SAMPLE, [geistWhole], 32)).toBeCloseTo(width(SAMPLE, [geistSubset], 32), 6);
    for (const shaper of [...shapers, geistSubset]) shaper.dispose();
  });

  test("the shaper's wasm is the pinned one", () => {
    const bytes = readFileSync(fileURLToPath(import.meta.resolve("harfbuzzjs/dist/harfbuzz.wasm")));
    expect(wasmProblem(bytes, "harfbuzz.wasm")).toBeUndefined();
    expect(wasmProblem(new Uint8Array([1]), "harfbuzz.wasm", "0".repeat(64))).toStartWith("harfbuzz.wasm has SHA-256 ");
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

  test("joiners and variation selectors don't decide the face; every other code point does", async () => {
    const baseOnly = await shaperFor("Geist", 400, "ae");
    const withAccent = await shaperFor("Geist", 400, "ae\u0301");
    // The face has "a" but no variation selector: it still draws the grapheme.
    expect(runs("a\ufe0f", [baseOnly]).map((r) => r.face)).toEqual([0]);
    expect(runs("a\u{e0100}", [baseOnly]).map((r) => r.face)).toEqual([0]);
    // A lone joiner goes to the first face.
    expect(runs("\u200d", [baseOnly, withAccent]).map((r) => r.face)).toEqual([0]);
    // HarfBuzz drops a lone joiner, so it shapes to nothing, which isn't a failure.
    expect(baseOnly.shape("\u200d")).toEqual({ em: 0, missing: false });
    // "e" plus a combining accent goes whole to the face that has both, not split across faces.
    expect(runs("e\u0301", [baseOnly, withAccent]).map((r) => [r.text, r.face])).toEqual([["e\u0301", 1]]);
    baseOnly.dispose();
    withAccent.dispose();
  });

  test("empty text has no runs and no width", () => {
    expect(runs("", [orbitron, geist])).toEqual([]);
    expect(width("", [orbitron, geist], 16)).toBe(0);
  });

  test("letter spacing adds its width after every grapheme, as a browser applies it", () => {
    const plain = width("ab·", [orbitron, geist], 20);
    expect(width("ab·", [orbitron, geist], 20, -0.5)).toBeCloseTo(plain - 1.5, 9);
    const fitted = fit("ab·ab·ab", [orbitron, geist], 20, plain, 2);
    expect(fitted.cut).toBe(true);
    expect(fitted.width).toBeLessThanOrEqual(plain);
  });

  test("in text with a cursive script, letter spacing counts only where it widens, since CSS Text 3 says not to and Chromium doesn't", () => {
    // Arabic: Chromium spaces neither its letters nor the hyphens between them, so a negative spacing isn't subtracted.
    const text = "ab مستودع-عربي";
    const plain = width(text, [orbitron, geist], 20);
    expect(width(text, [orbitron, geist], 20, -0.5)).toBe(plain);
    expect(width(text, [orbitron, geist], 20, 2)).toBeCloseTo(plain + 2 * graphemes(text).length, 9);
    // Hebrew isn't cursive: spaced as Latin is.
    expect(width("שלום", [orbitron, geist], 20, -0.5)).toBeCloseTo(width("שלום", [orbitron, geist], 20) - 2, 9);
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
    // "abc …" fits untrimmed, so only trimming the space gives "abc…".
    const max = width("abc …", [geist], 16) + 0.01;
    expect(width("abc d…", [geist], 16)).toBeGreaterThan(max);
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

  test("empty text fits whole, and no room at all gives nothing", () => {
    expect(fit("", [geist], 16, 10)).toEqual({ text: "", cut: false, width: 0 });
    expect(fit("abc", [geist], 16, 0)).toEqual({ text: "", cut: true, width: 0 });
  });

  test("text past MAX_SHAPE_UNITS is cut to it first, then fitted", () => {
    const fitted = fit("a".repeat(MAX_SHAPE_UNITS * 2), [geist], 16, 200);
    expect(fitted.cut).toBe(true);
    expect(fitted.text.endsWith(ELLIPSIS)).toBe(true);
    expect(fitted.width).toBeLessThanOrEqual(200);
  });

  test("when kerning makes a longer prefix narrower, what's kept still fits", () => {
    // A stand-in face whose widths don't grow with the prefix: "abc…" is narrower than "ab…".
    const uneven: Shaper = {
      covers: () => true,
      shape: (text) => ({ em: text === "abc…" ? 2 : text.length, missing: false }),
      dispose: () => {},
    };
    for (let max = 1; max <= 7; max++) {
      const fitted = fit("abcdef", [uneven], 1, max);
      expect(fitted.width).toBeLessThanOrEqual(max);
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
