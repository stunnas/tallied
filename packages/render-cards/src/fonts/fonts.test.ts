import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Font, parse } from "opentype.js";
import tokens from "../../../../tokens/tallied.tokens.json";
import manifest from "../../fonts/fonts.json";
import { MAX_FONT_URL_CHARS } from "../check/allow.ts";
import { checkCard } from "../check/check-card.ts";
import { chooseFace, FONT_FAMILIES, subsetFace } from "./faces.ts";
import { fontFace } from "./font-face.ts";
import { subsetFont } from "./subset.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const read = (path: string) => new Uint8Array(readFileSync(new URL(encodeURI(path), FONTS)));
const open = (bytes: Uint8Array): Font =>
  parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
/** Every name record's key in every platform's table, such as "copyright" or "fontFamily". */
const nameKeys = (font: Font) =>
  Object.values((font as unknown as { names: Record<string, Record<string, unknown>> }).names).flatMap(Object.keys);

type Entry = { file: string; sha256: string; axes?: Record<string, number[]>; weight?: number };
const families = manifest.families as unknown as Record<string, { folder: string; files: Entry[] }>;

// Enough of a card's text to cover Latin, accents, figures and the punctuation cards use.
const TEXT = "@example · 2026 Tallied 1,284 commits ÀéñüÇ–—“”…%#&";

describe("the font files", () => {
  test("every face a preset names, and the Geist Mono fallback, has files", () => {
    const named = new Set(["Geist Mono"]);
    for (const preset of Object.values(tokens.theme)) {
      for (const face of preset.$extensions["tallied.faces"]) named.add(face);
    }
    expect([...named].filter((face) => !FONT_FAMILIES.includes(face))).toEqual([]);
  });

  for (const [family, { folder, files }] of Object.entries(families)) {
    test(`${family}: the manifest matches the files, and its license is beside them`, () => {
      const onDisk = readdirSync(new URL(`${folder}/`, FONTS)).sort();
      expect(onDisk).toEqual([...files.map((f) => f.file), "OFL.txt"].sort());
      expect(readFileSync(new URL(`${folder}/OFL.txt`, FONTS), "utf8")).toContain("SIL Open Font License");
      for (const entry of files) {
        const bytes = read(`${folder}/${entry.file}`);
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
        const axes = open(bytes).tables.fvar?.axes ?? [];
        if (entry.axes === undefined) expect(axes).toEqual([]);
        else
          expect(Object.fromEntries(axes.map((a) => [a.tag, [a.minValue, a.defaultValue, a.maxValue]]))).toEqual(
            entry.axes,
          );
      }
    });
  }
});

describe("choosing a face", () => {
  test("a variable font is pinned at the weight, clamped to its range, with other axes at their defaults", () => {
    expect(chooseFace({ family: "Geist", weight: 600 })).toEqual({
      path: "geist/Geist[wght].ttf",
      weight: 600,
      axes: { wght: 600 },
    });
    expect(chooseFace({ family: "Schibsted Grotesk", weight: 300 }).weight).toBe(400);
    expect(chooseFace({ family: "Unbounded", weight: 950 }).weight).toBe(900);
    expect(chooseFace({ family: "Fredoka", weight: 500 }).axes).toEqual({ wght: 500, wdth: 100 });
  });

  test("an optical size axis follows the text size when given, clamped, and its default otherwise", () => {
    expect(chooseFace({ family: "Bricolage Grotesque", weight: 700, opticalSize: 48 }).axes.opsz).toBe(48);
    expect(chooseFace({ family: "Bricolage Grotesque", weight: 700, opticalSize: 8 }).axes.opsz).toBe(12);
    expect(chooseFace({ family: "Bricolage Grotesque", weight: 700 }).axes.opsz).toBe(96);
  });

  test("static files give the nearest weight: the heavier on a tie above 500, the lighter up to it", () => {
    expect(chooseFace({ family: "IBM Plex Mono", weight: 500 })).toEqual({
      path: "ibmplexmono/IBMPlexMono-Medium.ttf",
      weight: 500,
      axes: {},
    });
    expect(chooseFace({ family: "IBM Plex Mono", weight: 550 }).weight).toBe(600);
    expect(chooseFace({ family: "IBM Plex Mono", weight: 450 }).weight).toBe(400);
    expect(chooseFace({ family: "IBM Plex Mono", weight: 900 }).weight).toBe(700);
    expect(chooseFace({ family: "VT323", weight: 700 }).weight).toBe(400);
  });

  test("a family Tallied doesn't ship is refused", () => {
    expect(() => chooseFace({ family: "Comic Sans", weight: 400 })).toThrow('no font files for "Comic Sans"');
  });
});

describe("subsetting", () => {
  test("keeps the text's characters and no others, as one weight with no variations", async () => {
    const font = open((await subsetFace({ family: "Geist", weight: 400 }, "Tallied", FONTS)).bytes);
    for (const char of "Tallied") expect(font.charToGlyphIndex(char)).toBeGreaterThan(0);
    expect(font.charToGlyphIndex("Z")).toBe(0);
    expect(font.tables.fvar).toBeUndefined();
  });

  test("pins the weight: the same text is wider at 700 than at 400", async () => {
    const width = async (weight: number) =>
      open((await subsetFace({ family: "Geist", weight }, "Tallied", FONTS)).bytes).getAdvanceWidth("Tallied", 100);
    expect(await width(700)).toBeGreaterThan(await width(400));
  });

  test("drops the font's names but keeps its copyright and license notices", async () => {
    for (const family of ["IBM Plex Sans", "Orbitron", "IBM Plex Mono"]) {
      const keys = nameKeys(open((await subsetFace({ family, weight: 500 }, "Tallied", FONTS)).bytes));
      expect(keys).toContain("copyright");
      expect(keys).toContain("license");
      for (const name of [
        "fontFamily",
        "fullName",
        "postScriptName",
        "preferredFamily",
        "preferredSubfamily",
        "uniqueID",
      ]) {
        expect(keys).not.toContain(name);
      }
    }
  });

  test("an axis the font doesn't have is refused", async () => {
    await expect(subsetFont(read("geist/Geist[wght].ttf"), { text: "a", axes: { ital: 1 } })).rejects.toThrow(
      'no "ital" axis',
    );
    await expect(subsetFont(read("geist/Geist[wght].ttf"), { text: "a", axes: { weight: 1 } })).rejects.toThrow(
      "four-character",
    );
  });

  test("bytes that aren't a font are refused", async () => {
    await expect(subsetFont(new Uint8Array([1, 2, 3, 4]), { text: "a", axes: {} })).rejects.toThrow();
  });

  for (const family of FONT_FAMILIES) {
    test(`${family}: every card weight subsets into an embeddable face the card check accepts`, async () => {
      for (const weight of [400, 500, 600, 700]) {
        const face = await subsetFace({ family, weight, opticalSize: 32 }, TEXT, FONTS);
        expect(face.bytes.byteLength).toBeGreaterThan(0);
        const { rule, url } = fontFace("f1", face.bytes, face.weight);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>${rule} text{font-family:"f1"}</style><text>Tallied</text></svg>`;
        const result = checkCard(svg, { embeddedFonts: [url] });
        expect(result.ok ? [] : result.violations.map((v) => v.rule)).toEqual([]);
      }
    });
  }
});

describe("the @font-face rule", () => {
  test("names the face neutrally and embeds it as TrueType", () => {
    const { rule, url } = fontFace("f2", new Uint8Array([0, 1, 0, 0]), 700);
    expect(url).toBe("data:font/ttf;base64,AAEAAA==");
    expect(rule).toBe(`@font-face{font-family:"f2";src:url("${url}") format("truetype");font-weight:700}`);
  });

  test("refuses a name that isn't a plain lowercase word, a weight out of range, and a face over the cap", () => {
    const font = new Uint8Array([0, 1, 0, 0]);
    for (const name of ["Geist", "f 1", 'f"1', "", "1f"])
      expect(() => fontFace(name, font, 400)).toThrow("neutral face name");
    for (const weight of [0, 1001, 450.5]) expect(() => fontFace("f1", font, weight)).toThrow("isn't a font weight");
    expect(() => fontFace("f1", new Uint8Array(MAX_FONT_URL_CHARS), 400)).toThrow("over the cap");
  });
});

describe("in a bundle", () => {
  test("one bundled file subsets under Node with nothing beside it, and matches the result here", async () => {
    const node = Bun.which("node");
    if (node === null) throw new Error("Node isn't installed, so the bundle can't be checked");
    const dir = mkdtempSync(join(tmpdir(), "tallied-fonts-"));
    try {
      const entry = join(dir, "entry.ts");
      writeFileSync(
        entry,
        `import { subsetFace } from ${JSON.stringify(new URL("./faces.ts", import.meta.url).pathname)};
const face = await subsetFace({ family: "Bricolage Grotesque", weight: 700, opticalSize: 48 }, "Tallied 1,284", new URL(process.argv[2]));
console.log(Buffer.from(face.bytes).toString("base64"));`,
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
      const run = Bun.spawnSync([node, "index.js", pathToFileURL(FONTS.pathname).href], { cwd: join(dir, "out") });
      expect(run.stderr.toString()).toBe("");
      const here = await subsetFace(
        { family: "Bricolage Grotesque", weight: 700, opticalSize: 48 },
        "Tallied 1,284",
        FONTS,
      );
      expect(run.stdout.toString().trim()).toBe(Buffer.from(here.bytes).toString("base64"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
