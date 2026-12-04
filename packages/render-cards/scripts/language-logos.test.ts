import { describe, expect, test } from "bun:test";
import manifest from "../logos/language-logos.json" with { type: "json" };
import { LANGUAGE_LOGOS } from "../src/cards/language-logos.ts";
import { gitBlobId } from "./font-manifest.ts";
import {
  type Art,
  checkBlob,
  checkEntry,
  contrast,
  fullColor,
  logoArt,
  logosModule,
  MAX_FULL_COLOR_BYTES,
  type ManifestLogo,
  type Source,
  showsOn,
  simpleIconPath,
} from "./language-logos.ts";

const SOURCES = manifest.sources as Readonly<Record<string, Source>>;
const PATH = "M0 0h24v24H0z";
const encode = (text: string) => new TextEncoder().encode(text);
const icon = (path: string) =>
  encode(
    `<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Example</title><path d="${path}"/></svg>`,
  );
const svg = (inner: string, root = 'viewBox="0 0 128 128"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inner}</svg>`;
const logo = (bytes: Uint8Array, extra: Partial<ManifestLogo> = {}): ManifestLogo => ({
  brand: "Example",
  source: "simple-icons",
  file: "icons/example.svg",
  gitBlob: gitBlobId(bytes),
  languages: ["Example"],
  color: "chart",
  license: "none found",
  ...extra,
});

describe("the manifest's entries", () => {
  test("refuse a source, path, blob ID, color rule, hex or mark the script doesn't know", () => {
    const one = logo(icon(PATH));
    expect(() => checkEntry({ ...one, source: "elsewhere" }, SOURCES)).toThrow("isn't pinned");
    for (const file of ["../x.svg", "icons/../x.svg", "/icons/x.svg", "icons/x.png", "Icons/X.svg"]) {
      expect(() => checkEntry({ ...one, file }, SOURCES)).toThrow("isn't a logo path");
    }
    expect(() => checkEntry({ ...one, gitBlob: "abc" }, SOURCES)).toThrow("isn't a SHA");
    expect(() => checkEntry({ ...one, color: "brand" }, SOURCES)).toThrow("isn't chart, mono or own");
    expect(() => checkEntry({ ...one, color: "own" }, SOURCES)).toThrow("an own-color logo is");
    expect(() => checkEntry({ ...one, color: "own", hex: "red" }, SOURCES)).toThrow("isn't a color");
    expect(() => checkEntry({ ...one, source: "devicon", mark: "©", color: "own" }, SOURCES)).toThrow("isn't ™ or ®");
  });

  test("every entry in the manifest passes", () => {
    for (const l of manifest.logos as readonly ManifestLogo[]) expect(() => checkEntry(l, SOURCES)).not.toThrow();
  });
});

describe("reading a file", () => {
  test("refuses one whose blob ID isn't the pinned one", () => {
    expect(() => checkBlob("x", encode("x"), "0".repeat(40))).toThrow("not the pinned");
    const bytes = icon(PATH);
    expect(() => logoArt(logo(bytes, { gitBlob: "0".repeat(40) }), bytes, "example")).toThrow("not the pinned");
  });

  test("takes a Simple Icons file's one path, and refuses anything else on the 24 grid", () => {
    expect(simpleIconPath("x", icon(PATH))).toBe(PATH);
    for (const bytes of [
      encode(`<svg role="img" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="${PATH}"/></svg>`),
      encode(svg(`<path d="${PATH}"/><path d="${PATH}"/>`, 'role="img" viewBox="0 0 24 24"')),
      icon('M0 0" onload="x'),
      icon("url(#a)"),
    ]) {
      expect(() => simpleIconPath("x", bytes)).toThrow("isn't a single path on the 24 grid");
    }
    expect(() => simpleIconPath("x", new Uint8Array([0x3c, 0xff]))).toThrow("isn't UTF-8");
  });
});

describe("a full-color logo", () => {
  test("keeps its shapes and gradients, prefixing ids and pointing its paint at them", () => {
    const art = fullColor(
      "x",
      svg(
        '<linearGradient id="a"><stop offset="0" stop-color="#FF0000"/></linearGradient><path d="M0 0h9" fill="url(#a)"/>',
      ),
      "logo-x-",
    );
    expect(art.size).toBe(128);
    expect(art.nodes).toEqual([
      [
        "g",
        { fill: "#000000" },
        [
          ["linearGradient", { id: "logo-x-a" }, [["stop", { offset: "0", "stop-color": "#ff0000" }, []]]],
          ["path", { d: "M0 0h9", fill: "url(#logo-x-a)" }, []],
        ],
      ],
    ]);
    // Black is the default fill, but nothing here takes it.
    expect(art.used).toEqual(["#ff0000"]);
  });

  test("writes out the default black fill and counts it only when a shape takes it", () => {
    expect(fullColor("x", svg('<path d="M0 0"/>'), "p-").used).toEqual(["#000000"]);
    expect(fullColor("x", svg('<g fill="#123456"><path d="M0 0"/></g>'), "p-").used).toEqual(["#123456"]);
    expect(fullColor("x", svg('<path d="M0 0"/>', 'viewBox="0 0 72 72" fill="white"'), "p-").used).toEqual(["#ffffff"]);
  });

  test("refuses anything a card mustn't hold, or that it can't tell is plain", () => {
    for (const [inner, message] of [
      ['<image href="https://example.com/x.png"/>', "has a image"],
      ["<script>alert(1)</script>", "has a script"],
      ['<path d="M0 0" onclick="x"/>', "has onclick"],
      ['<path d="M0 0" style="fill:red"/>', "has style"],
      ['<path d="M0 0" fill="url(#missing)"/>', "points at an id it doesn't have"],
      ['<path d="M0 0" fill="url(https://example.com/#a)"/>', "isn't hex, none or one of its gradients"],
      ['<path d="M0 0" fill="currentColor"/>', "isn't hex, none or one of its gradients"],
      ["<text>JS</text>", "has a text"],
      ["stray", "has text"],
      ["<!-- note -->", "isn't plain SVG"],
    ] as const) {
      expect(() => fullColor("x", svg(inner), "p-")).toThrow(message);
    }
    expect(() => fullColor("x", svg("", 'viewBox="0 0 128 64"'), "p-")).toThrow("no square viewBox");
    expect(() => fullColor("x", svg("", 'viewBox="0 0 128 128" onload="x"'), "p-")).toThrow("svg has onload");
  });

  test("is drawn in a mode only when one of its colors reaches 3:1 on every preset's card there", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(showsOn("light", ["#000000"])).toBe(true);
    expect(showsOn("dark", ["#000000"])).toBe(false);
    expect(showsOn("dark", ["#000000", "#ffffff"])).toBe(true);
    const own = (inner: string): Art => {
      const bytes = encode(svg(inner));
      return logoArt(logo(bytes, { source: "devicon", color: "own" }), bytes, "x");
    };
    expect(own('<path d="M0 0"/>')).toMatchObject({ onLight: true, onDark: false });
    expect(own('<path d="M0 0" fill="#ffffff"/>')).toMatchObject({ onLight: false, onDark: true });
    // With today's presets every single color reaches 3:1 in one mode or the other, so no file can reach the guard
    // for a logo that shows in neither; it stays for a preset that would change that.
  });

  test("refuses a file over the byte budget a 12 px mark needs", () => {
    const bytes = encode(svg(`<path d="M0 0${" h1".repeat(MAX_FULL_COLOR_BYTES / 3)}"/>`));
    expect(() => logoArt(logo(bytes, { source: "devicon", color: "own" }), bytes, "x")).toThrow("is over");
  });
});

describe("the generated module", () => {
  test("refuses a language with two logos, and a logo with no art", () => {
    const one = logo(icon(PATH));
    const art = new Map<string, Art>([["Example", { kind: "path", path: PATH }]]);
    expect(() => logosModule(SOURCES, [one, { ...one }], art)).toThrow("Example has two logos");
    expect(() => logosModule(SOURCES, [{ ...one, brand: "Missing" }], art)).toThrow("no art for Missing");
  });

  test("holds exactly the manifest's languages, color rules, credits and marks", () => {
    const fields = (l: { brand: string; color: string; credit?: string; mark?: string }) => ({
      brand: l.brand,
      color: l.color,
      credit: l.credit,
      mark: l.mark,
    });
    const expected = Object.fromEntries(
      (manifest.logos as readonly ManifestLogo[]).flatMap((l) => l.languages.map((language) => [language, fields(l)])),
    );
    const actual = Object.fromEntries(Object.entries(LANGUAGE_LOGOS).map(([language, l]) => [language, fields(l)]));
    expect(actual).toEqual(expected);
  });

  test("is what the script writes from the manifest and the art it holds", async () => {
    const generated = await Bun.file(new URL("../src/cards/language-logos.ts", import.meta.url)).text();
    const art = new Map<string, Art>(
      (manifest.logos as readonly ManifestLogo[]).map((l) => {
        const drawn = LANGUAGE_LOGOS[l.languages[0] ?? ""];
        if (drawn === undefined) throw new Error(`no logo for ${l.brand}`);
        return [
          l.brand,
          drawn.color === "own"
            ? { kind: "full", size: drawn.size, nodes: drawn.art, onLight: drawn.onLight, onDark: drawn.onDark }
            : { kind: "path", path: drawn.path },
        ];
      }),
    );
    expect(logosModule(SOURCES, manifest.logos as readonly ManifestLogo[], art)).toBe(generated);
  });

  test("LOGO-CREDITS.txt holds every credit, every licence file's text and each source's licence", async () => {
    const written = await Bun.file(new URL("../logos/LOGO-CREDITS.txt", import.meta.url)).text();
    for (const l of manifest.logos as readonly ManifestLogo[]) {
      expect(written).toContain(`${l.brand} (${l.languages.join(", ")}), from ${l.source}`);
      if (l.credit !== undefined) expect(written).toContain(l.credit);
      for (const f of l.licenseFiles ?? []) expect(written).toContain(`${f.repository}/blob/${f.commit}/${f.path}\n\n`);
    }
    for (const [name, s] of Object.entries(SOURCES)) expect(written).toContain(`${name} ${s.release} (${s.repository}`);
    expect(written).toContain("CC0 1.0 Universal");
    expect(written).toContain("Permission is hereby granted, free of charge");
  });
});
