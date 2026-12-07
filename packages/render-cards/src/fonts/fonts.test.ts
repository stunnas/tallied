import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Font, parse } from "opentype.js";
import tokens from "../../../../tokens/tallied.tokens.json";
import manifest from "../../fonts/fonts.json";
import { gitBlobId } from "../../scripts/font-manifest.ts";
import { MAX_FONT_URL_CHARS } from "../check/allow.ts";
import { checkCard } from "../check/check-card.ts";
import { fromBase64, toBase64 } from "./base64.ts";
import { chooseFace, FONT_FAMILIES, readFontFile, subsetFace } from "./faces.ts";
import { fontFace } from "./font-face.ts";
import { HARFBUZZ_SHA256, wasmProblem } from "./harfbuzz-wasm.ts";
import { remoteFont } from "./remote.ts";
import { subsetFont } from "./subset.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const read = (path: string) => new Uint8Array(readFileSync(new URL(encodeURI(path), FONTS)));
const open = (bytes: Uint8Array): Font =>
  parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
/** Every name record in every platform's table, as [key, text]: "copyright", "fontFamily", "256" and so on. */
const nameRecords = (font: Font): [string, string][] =>
  Object.values(font.names).flatMap((records) =>
    Object.entries(records).flatMap(([key, byLanguage]) =>
      Object.values(byLanguage).map((text): [string, string] => [key, text]),
    ),
  );
/** The records that must travel with every copy of an OFL font, and may name it. */
const NOTICES = ["copyright", "license", "licenseURL"];

type Entry = { file: string; sha256: string; gitBlob: string; axes?: Record<string, number[]>; weight?: number };
const families = manifest.families as unknown as Record<
  string,
  { folder: string; license: { file: string; gitBlob: string }; files: Entry[] }
>;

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

  for (const [family, { folder, license, files }] of Object.entries(families)) {
    test(`${family}: the manifest matches the files, and its license is beside them`, () => {
      const onDisk = readdirSync(new URL(`${folder}/`, FONTS)).sort();
      expect(onDisk).toEqual([...files.map((f) => f.file), license.file].sort());
      const licenseBytes = read(`${folder}/${license.file}`);
      expect(new TextDecoder().decode(licenseBytes)).toContain("SIL Open Font License");
      expect(gitBlobId(licenseBytes)).toBe(license.gitBlob);
      for (const entry of files) {
        const bytes = read(`${folder}/${entry.file}`);
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
        expect(gitBlobId(bytes)).toBe(entry.gitBlob);
        const font = open(bytes);
        const axes = font.tables.fvar?.axes ?? [];
        if (entry.axes === undefined) {
          expect(axes).toEqual([]);
          expect(font.tables.os2?.usWeightClass).toBe(entry.weight);
        } else
          expect(Object.fromEntries(axes.map((a) => [a.tag, [a.minValue, a.defaultValue, a.maxValue]]))).toEqual(
            entry.axes,
          );
      }
    });
  }

  test("a git blob ID is the one git gives the same bytes", () => {
    expect(gitBlobId(new TextEncoder().encode("hello\n"))).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });

  test("the subsetter's wasm is checked against its pinned hash", () => {
    expect(wasmProblem(new Uint8Array([1]), "harfbuzz-subset.wasm", "0".repeat(64))).toBe(
      `harfbuzz-subset.wasm has SHA-256 4bf5122f344554c53bde2ebb8cd2b7e3d1600ad631c385a5d7cce23c7785459a, not the pinned ${"0".repeat(64)}`,
    );
    const wasm = readFileSync(fileURLToPath(import.meta.resolve("harfbuzzjs/dist/harfbuzz-subset.wasm")));
    expect(wasmProblem(wasm, "harfbuzz-subset.wasm")).toBeUndefined();
    for (const hash of Object.values(HARFBUZZ_SHA256)) expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("choosing a face", () => {
  test("a variable font is pinned at the weight, clamped to its range, with other axes at their defaults", () => {
    expect(chooseFace({ family: "Geist", weight: 600 })).toEqual({
      path: "geist/Geist[wght].ttf",
      sha256: "73894e0448cae90a92b6c2f8732b7bb9acb7b94c418bff559dad4a18e1de9659",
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
    expect(chooseFace({ family: "Bricolage Grotesque", weight: 700, opticalSize: 200 }).axes.opsz).toBe(96);
    expect(chooseFace({ family: "Bricolage Grotesque", weight: 700 }).axes.opsz).toBe(96);
  });

  test("static files give the nearest weight: the heavier on a tie above 500, the lighter up to it", () => {
    expect(chooseFace({ family: "IBM Plex Mono", weight: 500 })).toEqual({
      path: "ibmplexmono/IBMPlexMono-Medium.ttf",
      sha256: "a9b4c49bb299e05b5f6c481e7fb5e78943d2793249a0c8874ab574a2d1ea6755",
      weight: 500,
      axes: {},
    });
    expect(chooseFace({ family: "IBM Plex Mono", weight: 550 }).weight).toBe(600);
    expect(chooseFace({ family: "IBM Plex Mono", weight: 450 }).weight).toBe(400);
    expect(chooseFace({ family: "IBM Plex Mono", weight: 900 }).weight).toBe(700);
    expect(chooseFace({ family: "VT323", weight: 700 }).weight).toBe(400);
  });

  test("a remote family is pinned from its manifest entry, and needs a remote source to be read", async () => {
    const sc = remoteFont("Noto Sans SC");
    if (sc === undefined) throw new Error("Noto Sans SC isn't a remote font");
    expect(chooseFace({ family: "Noto Sans SC", weight: 700 })).toEqual({
      path: "notosanssc/NotoSansSC[wght].ttf",
      remote: sc,
      weight: 700,
      axes: { wght: 700 },
    });
    await expect(subsetFace({ family: "Noto Sans SC", weight: 700 }, "漢", FONTS)).rejects.toThrow(
      "needs a remote font source",
    );
  });

  test("a family Tallied doesn't ship is refused", () => {
    expect(() => chooseFace({ family: "Comic Sans", weight: 400 })).toThrow('no font files for "Comic Sans"');
    expect(() => chooseFace({ family: "constructor", weight: 400 })).toThrow('no font files for "constructor"');
  });

  test("the fonts folder must be given as a folder, ending in /", async () => {
    await expect(
      subsetFace({ family: "Geist", weight: 400 }, "a", new URL("../../fonts", import.meta.url)),
    ).rejects.toThrow('must end in "/"');
  });
});

describe("fonts from a function, as the dashboard fetches them", () => {
  const fromFolder = async (path: string) =>
    new Uint8Array(await Bun.file(new URL(encodeURI(path), FONTS)).arrayBuffer());

  test("give the same subset as the fonts folder, asked for by the file's path in it", async () => {
    const asked: string[] = [];
    const fetched = await subsetFace({ family: "Geist", weight: 400 }, "Tallied", async (path) => {
      asked.push(path);
      return fromFolder(path);
    });
    const folder = await subsetFace({ family: "Geist", weight: 400 }, "Tallied", FONTS);
    expect(asked).toEqual([chooseFace({ family: "Geist", weight: 400 }).path]);
    expect(fetched.bytes).toEqual(folder.bytes);
  });

  test("are refused when their bytes aren't the file Tallied ships", async () => {
    const tampered = async (path: string) => {
      const bytes = await fromFolder(path);
      bytes[100] = (bytes[100] ?? 0) ^ 1;
      return bytes;
    };
    await expect(subsetFace({ family: "Geist", weight: 400 }, "a", tampered)).rejects.toThrow(
      "isn't the font Tallied ships (its SHA-256 differs)",
    );
  });

  test("need the file's recorded hash, which every font Tallied ships has", async () => {
    await expect(readFontFile(async () => new Uint8Array(1), "x.ttf", undefined)).rejects.toThrow(
      "has no recorded SHA-256",
    );
    for (const family of FONT_FAMILIES)
      expect([family, chooseFace({ family, weight: 400 }).sha256]).toEqual([
        family,
        expect.stringMatching(/^[0-9a-f]{64}$/),
      ]);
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

  test("keeps the text it can draw and leaves out what it can't, and refuses empty text", async () => {
    const font = open((await subsetFace({ family: "Geist", weight: 400 }, "Tallied 漢", FONTS)).bytes);
    expect(font.charToGlyphIndex("T")).toBeGreaterThan(0);
    expect(font.charToGlyphIndex("漢")).toBe(0);
    await expect(subsetFace({ family: "Geist", weight: 400 }, "", FONTS)).rejects.toThrow("no text to subset");
  });

  test("an axis the font doesn't have is refused", async () => {
    await expect(subsetFont(read("geist/Geist[wght].ttf"), { text: "a", axes: { ital: 1 } })).rejects.toThrow(
      'no "ital" axis',
    );
    await expect(subsetFont(read("geist/Geist[wght].ttf"), { text: "a", axes: { weight: 1 } })).rejects.toThrow(
      "four-character",
    );
  });

  test("bytes that aren't a font are refused, and the next subset still works", async () => {
    await expect(subsetFont(new Uint8Array([1, 2, 3, 4]), { text: "a", axes: {} })).rejects.toThrow(
      "HarfBuzz couldn't subset the font",
    );
    expect((await subsetFace({ family: "Geist", weight: 400 }, "a", FONTS)).bytes.byteLength).toBeGreaterThan(0);
  });

  for (const family of FONT_FAMILIES) {
    test(`${family}: every card weight subsets into an embeddable face the card check accepts, with its notices and no name`, async () => {
      // A family's own name, and its first word for names such as "IBM Plex", may appear only in the notices.
      const names = [family, family.split(" ")[0] === "IBM" ? "Plex" : (family.split(" ")[0] ?? family)];
      for (const weight of [400, 500, 600, 700]) {
        const face = await subsetFace({ family, weight, opticalSize: 32 }, TEXT, FONTS);
        expect(face.bytes.byteLength).toBeGreaterThan(0);
        const records = nameRecords(open(face.bytes));
        expect(records.map(([key]) => key)).toEqual(expect.arrayContaining(["copyright", "license"]));
        const naming = records.filter(
          ([key, text]) => !NOTICES.includes(key) && names.some((n) => text.toLowerCase().includes(n.toLowerCase())),
        );
        expect(naming).toEqual([]);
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
    // In CI, the Node the Action runs on (action.yml's `using`); locally, whichever is installed.
    if (process.env.CI !== undefined) {
      const runtime = /using: node(\d+)/.exec(
        readFileSync(new URL("../../../../action.yml", import.meta.url), "utf8"),
      )?.[1];
      expect(Bun.spawnSync([node, "--version"]).stdout.toString()).toStartWith(`v${runtime}.`);
    }
    const dir = mkdtempSync(join(tmpdir(), "tallied-fonts-"));
    try {
      const entry = join(dir, "entry.ts");
      writeFileSync(
        entry,
        `import { subsetFace } from ${JSON.stringify(fileURLToPath(new URL("./faces.ts", import.meta.url)))};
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
      const run = Bun.spawnSync([node, "index.js", FONTS.href], { cwd: join(dir, "out"), timeout: 20_000 });
      expect(run.stderr.toString()).toBe("");
      expect(run.exitCode).toBe(0);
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

describe("toBase64 and fromBase64", () => {
  test("toBase64 writes what Node's Buffer writes, for a whole font, an empty array, odd lengths and long inputs", () => {
    const font = readFileSync(new URL("geist/Geist[wght].ttf", FONTS));
    for (const bytes of [
      new Uint8Array(font),
      new Uint8Array(0),
      new Uint8Array([0, 255, 1]),
      new Uint8Array(font.subarray(0, 0x8000 + 1)),
    ]) {
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
    }
  });

  test("fromBase64 reads back what toBase64 writes, and refuses text that isn't base64", () => {
    const font = new Uint8Array(readFileSync(new URL("geist/Geist[wght].ttf", FONTS)));
    expect(fromBase64(toBase64(font))).toEqual(font);
    expect(fromBase64("")).toEqual(new Uint8Array(0));
    expect(() => fromBase64("<html>")).toThrow();
  });
});
