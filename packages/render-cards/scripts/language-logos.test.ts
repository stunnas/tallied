import { describe, expect, test } from "bun:test";
import manifest from "../logos/language-logos.json" with { type: "json" };
import { LANGUAGE_LOGOS, type LogoNode } from "../src/cards/language-logos.ts";
import { gitBlobId } from "./font-manifest.ts";
import {
  type Art,
  checkBlob,
  checkEntry,
  checkHexes,
  checkOneColorListings,
  checkSources,
  creditsText,
  fullColor,
  logoArt,
  logosModule,
  MAX_FULL_COLOR_BYTES,
  type ManifestLogo,
  prefixOf,
  type Source,
  simpleIconPath,
  simpleIconsSlug,
} from "./language-logos.ts";

const SOURCES = manifest.sources as Readonly<Record<string, Source>>;
const LOGOS = manifest.logos as readonly ManifestLogo[];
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
const own = (inner: string, extra: Partial<ManifestLogo> = {}): Art => {
  const bytes = encode(svg(inner));
  return logoArt(logo(bytes, { source: "devicon", color: "own", ...extra }), bytes);
};

describe("the manifest's entries and sources", () => {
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
    expect(() => checkEntry({ ...one, source: "devicon", color: "own", mark: "©" }, SOURCES)).toThrow("isn't ™ or ®");
    expect(() => checkEntry({ ...one, mark: "™" }, SOURCES)).toThrow("has a mark but isn't own-color");
    expect(() => checkEntry({ ...one, only: "light" }, SOURCES)).toThrow("only isn't light or dark");
    expect(() => checkEntry({ ...one, source: "devicon", color: "own", only: "dim" }, SOURCES)).toThrow(
      "only isn't light or dark",
    );
    const licenseFiles = [
      { repository: "https://github.com/x/y", commit: "0".repeat(40), path: "LICENSE", gitBlob: "x" },
    ];
    expect(() => checkEntry({ ...one, licenseFiles }, SOURCES)).toThrow("licence file blob ID isn't a SHA");
  });

  test("refuse a source name, path or SHA that isn't safe to read", () => {
    const good = SOURCES.devicon;
    if (good === undefined) throw new Error("no devicon source");
    expect(() => checkSources(SOURCES)).not.toThrow();
    expect(() => checkSources({ "../x": good })).toThrow("isn't a source name");
    expect(() => checkSources({ x: { ...good, licensePath: "../LICENSE" } })).toThrow("isn't a source file path");
    expect(() => checkSources({ x: { ...good, licensePath: "/etc/passwd" } })).toThrow("isn't a source file path");
    expect(() => checkSources({ x: { ...good, dataPath: "data/../../x" } })).toThrow("isn't a source file path");
    expect(() => checkSources({ x: { ...good, commit: "main" } })).toThrow("isn't a SHA");
    expect(() => checkSources({ x: { ...good, dataBlob: "x" } })).toThrow("data blob isn't a SHA");
  });

  test("refuse an own-color Simple Icons shape whose hex isn't Simple Icons'", () => {
    const one = logo(icon(PATH), { color: "own", hex: "#B5314C" });
    expect(() => checkHexes([one], new Map([["Example", "#b5314c"]]))).not.toThrow();
    expect(() => checkHexes([one], new Map([["Example", "#000000"]]))).toThrow("isn't Simple Icons' #000000");
    expect(() => checkHexes([one], new Map())).toThrow("isn't Simple Icons' undefined");
  });

  test("every entry and source in the manifest passes", () => {
    for (const l of LOGOS) expect(() => checkEntry(l, SOURCES)).not.toThrow();
    expect(() => checkSources(SOURCES)).not.toThrow();
  });
});

describe("reading a file", () => {
  test("refuses one whose blob ID isn't the pinned one", () => {
    expect(() => checkBlob("x", encode("x"), "0".repeat(40))).toThrow("not the pinned");
    const bytes = icon(PATH);
    expect(() => logoArt(logo(bytes, { gitBlob: "0".repeat(40) }), bytes)).toThrow("not the pinned");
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

  test("draws a one-color Simple Icons shape in its hex, in both modes", () => {
    const bytes = icon(PATH);
    expect(logoArt(logo(bytes, { color: "own", hex: "#B5314C" }), bytes)).toEqual({
      kind: "full",
      size: 24,
      nodes: [["path", { d: PATH, fill: "#b5314c" }, []]],
      onLight: true,
      onDark: true,
      colors: [["#b5314c", 1]],
      shape: { size: 24, nodes: [["path", { d: PATH }, []]] },
    });
    expect(logoArt(logo(bytes), bytes)).toEqual({ kind: "path", path: PATH });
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
    expect(art.used).toEqual([["#ff0000", 1]]);
  });

  test("writes out the default black fill and counts it only when a shape takes it", () => {
    expect(fullColor("x", svg('<path d="M0 0"/>'), "p-").used).toEqual([["#000000", 1]]);
    expect(fullColor("x", svg('<g fill="#123456"><path d="M0 0"/></g>'), "p-").used).toEqual([["#123456", 1]]);
    expect(fullColor("x", svg('<path d="M0 0"/>', 'viewBox="0 0 72 72" fill="white"'), "p-").used).toEqual([
      ["#ffffff", 1],
    ]);
  });

  test("writes out a stop's default color, black", () => {
    const art = fullColor("x", svg('<linearGradient id="a"><stop offset="1"/></linearGradient>'), "p-");
    expect(art.nodes[0]?.[2]).toEqual([
      ["linearGradient", { id: "p-a" }, [["stop", { offset: "1", "stop-color": "#000000" }, []]]],
    ]);
    expect(art.used).toEqual([["#000000", 1]]);
  });

  test("weighs a color by the opacity it and its parents are drawn at", () => {
    const art = fullColor("x", svg('<g opacity="0.5"><path d="M0 0" fill="#000" fill-opacity="0.4"/></g>'), "p-");
    expect(art.used).toEqual([["#000", 0.2]]);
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
    expect(fullColor("x", svg('<path d="M0 0"/>', 'xml:space="preserve" viewBox="0 0 128 128"'), "p-").size).toBe(128);
    // Only the root's xml:space="preserve" is dropped: anywhere else, or any other value, is still refused.
    expect(() => fullColor("x", svg('<g xml:space="preserve"><path d="M0 0"/></g>'), "p-")).toThrow("isn't plain SVG");
    expect(() => fullColor("x", svg("", 'xml:space="default" viewBox="0 0 128 128"'), "p-")).toThrow("isn't plain SVG");
    expect(() => fullColor("x", svg("", 'viewBox="0 0 128 128" onload="x"'), "p-")).toThrow("svg has onload");
  });

  test("is drawn in both modes whatever its colors, unless the manifest's `only` keeps it to one", () => {
    expect(own('<path d="M0 0"/>')).toMatchObject({ onLight: true, onDark: true });
    expect(own('<path d="M0 0" fill="#ffffff" opacity="0.1"/>')).toMatchObject({ onLight: true, onDark: true });
    const black = '<path d="M0 0" fill="#000000"/>';
    expect(own(black, { only: "light" })).toMatchObject({ onLight: true, onDark: false });
    expect(own(black, { only: "dark" })).toMatchObject({ onLight: false, onDark: true });
  });

  test("refuses a file over the byte budget a 12 px mark needs", () => {
    expect(() => own(`<path d="M0 0${" h1".repeat(MAX_FULL_COLOR_BYTES / 3)}"/>`)).toThrow("is over");
  });

  test("in one color, takes its own art as its shape, without its colors, gradients or ids", () => {
    const art = own(
      '<defs><linearGradient id="a"><stop offset="0" stop-color="#123456"/></linearGradient></defs>' +
        '<path id="p" d="M0 0" fill="#123456" fill-opacity="1"/><path d="M1 1" fill="none"/>',
    );
    expect(art.kind === "full" ? art.shape : undefined).toEqual({
      size: 128,
      nodes: [
        [
          "g",
          {},
          [
            ["path", { d: "M0 0" }, []],
            ["path", { d: "M1 1", fill: "none" }, []],
          ],
        ],
      ],
    });
  });

  test("in more than one color, takes its shape from its oneColor file, checked like its own", () => {
    const two = encode(svg('<path d="M0 0" fill="#000000"/><path d="M1 1" fill="#ffffff"/>'));
    const fullLogo = logo(two, { source: "devicon", color: "own" });
    expect(() => logoArt(fullLogo, two)).toThrow("needs a oneColor file");
    const shapeBytes = icon(PATH);
    const oneColor = { source: "simple-icons", file: "icons/example.svg", gitBlob: gitBlobId(shapeBytes) };
    const art = logoArt({ ...fullLogo, oneColor }, two, shapeBytes);
    expect(art.kind === "full" ? art.shape : undefined).toEqual({ size: 24, nodes: [["path", { d: PATH }, []]] });
    expect(() => logoArt({ ...fullLogo, oneColor: { ...oneColor, gitBlob: "0".repeat(40) } }, two, shapeBytes)).toThrow(
      "not the pinned",
    );
    expect(() => logoArt({ ...fullLogo, oneColor }, two)).toThrow("oneColor file wasn't read");
    // A devicon plain file in more than one color isn't one color after all.
    const plain = { source: "devicon", file: "icons/example/example-plain.svg", gitBlob: gitBlobId(two) };
    expect(() => logoArt({ ...fullLogo, oneColor: plain }, two, two)).toThrow(
      "example-plain.svg has more than one color",
    );
  });

  test("its oneColor is refused anywhere but on a full-color file, or from a source the script doesn't know", () => {
    const full = { ...logo(icon(PATH)), source: "devicon", color: "own" };
    const oneColor = { source: "simple-icons", file: "icons/example.svg", gitBlob: "a".repeat(40) };
    expect(() => checkEntry({ ...full, oneColor }, SOURCES)).not.toThrow();
    expect(() => checkEntry({ ...logo(icon(PATH)), oneColor }, SOURCES)).toThrow("isn't a full-color file");
    expect(() => checkEntry({ ...full, oneColor: { ...oneColor, source: "dotnet-brand" } }, SOURCES)).toThrow(
      "isn't simple-icons or devicon",
    );
    expect(() => checkEntry({ ...full, oneColor: { ...oneColor, file: "../x.svg" } }, SOURCES)).toThrow(
      "isn't a logo path",
    );
    expect(() => checkEntry({ ...full, oneColor: { ...oneColor, gitBlob: "x" } }, SOURCES)).toThrow(
      "oneColor blob ID isn't a SHA",
    );
    // A source the manifest names but doesn't pin here.
    const onlyDevicon = { devicon: SOURCES.devicon as Source };
    expect(() => checkEntry({ ...full, oneColor }, onlyDevicon)).toThrow("oneColor source isn't pinned");
    expect(() => checkEntry({ ...logo(icon(PATH)), color: "own", hex: "#123456", oneColor }, SOURCES)).toThrow(
      "isn't a full-color file",
    );
  });

  test("takes a devicon plain oneColor file in one color as its shape, without its color", () => {
    const two = encode(svg('<path d="M0 0" fill="#000000"/><path d="M1 1" fill="#ffffff"/>'));
    const plainBytes = encode(svg('<path id="a" d="M2 2" fill="#EA2D2E"/>'));
    const plain = { source: "devicon", file: "icons/example/example-plain.svg", gitBlob: gitBlobId(plainBytes) };
    const art = logoArt(logo(two, { source: "devicon", color: "own", oneColor: plain }), two, plainBytes);
    expect(art.kind === "full" ? art.shape : undefined).toEqual({
      size: 128,
      nodes: [["g", {}, [["path", { d: "M2 2" }, []]]]],
    });
  });

  test("refuses a oneColor file's bytes for a logo that names none, and art in one color at more than one opacity", () => {
    const one = encode(svg('<path d="M0 0" fill="#000000"/>'));
    expect(() => logoArt(logo(one, { source: "devicon", color: "own" }), one, one)).toThrow("no oneColor to read");
    const layered = encode(svg('<path d="M0 0" fill="#000000"/><path d="M1 1" fill="#000000" opacity="0.5"/>'));
    expect(() => logoArt(logo(layered, { source: "devicon", color: "own" }), layered)).toThrow("needs a oneColor file");
  });

  test("its oneColorCredit goes with a full-color logo's credit, and nowhere else", () => {
    const full = { ...logo(icon(PATH)), source: "devicon", color: "own", credit: "C." };
    expect(() => checkEntry({ ...full, oneColorCredit: "C, recoloured." }, SOURCES)).not.toThrow();
    // One a licence forbids recoloring is never drawn in one color, so it has no oneColorCredit.
    expect(() => checkEntry({ ...full, neverRecolor: "its licence" }, SOURCES)).not.toThrow();
    expect(() => checkEntry({ ...full, neverRecolor: "its licence", oneColorCredit: "C." }, SOURCES)).toThrow(
      "has a oneColorCredit",
    );
    expect(() => checkEntry({ ...logo(icon(PATH)), neverRecolor: "its licence" }, SOURCES)).toThrow(
      "has neverRecolor but isn't a full-color logo",
    );
    expect(() => checkEntry(full, SOURCES)).toThrow("has a oneColorCredit");
    expect(() => checkEntry({ ...logo(icon(PATH)), credit: "C.", oneColorCredit: "C." }, SOURCES)).toThrow(
      "has a oneColorCredit",
    );
  });

  test("each Simple Icons one-color version is one Simple Icons lists, credited where its licence asks", () => {
    const full = { ...logo(icon(PATH)), source: "devicon", color: "own" };
    const shape = (file: string) => ({ source: "simple-icons", file, gitBlob: "a".repeat(40) });
    const icons = [
      { title: "Shared", license: { type: "CC-BY-SA-4.0" } },
      { title: "Free", license: { type: "CC0-1.0" } },
      { title: "Plain" },
      { title: "Named Otherwise", slug: "named" },
    ];
    // An icon whose data gives a slug is found under it, not under its title's.
    expect(() => checkOneColorListings([{ ...full, oneColor: shape("icons/named.svg") }], icons)).not.toThrow();
    expect(() => checkOneColorListings([{ ...full, oneColor: shape("icons/namedotherwise.svg") }], icons)).toThrow(
      "isn't an icon Simple Icons' data lists",
    );
    expect(checkOneColorListings([{ ...full, oneColor: shape("icons/plain.svg") }], icons)).toEqual(
      new Map([
        ["icons/shared.svg", "CC-BY-SA-4.0"],
        ["icons/free.svg", "CC0-1.0"],
      ]),
    );
    expect(() => checkOneColorListings([{ ...full, oneColor: shape("icons/missing.svg") }], icons)).toThrow(
      "isn't an icon Simple Icons' data lists",
    );
    expect(() => checkOneColorListings([{ ...full, oneColor: shape("icons/shared.svg") }], icons)).toThrow(
      "listed under CC-BY-SA-4.0, so it needs a oneColorCredit",
    );
    const credited = { ...full, oneColor: shape("icons/shared.svg"), oneColorCredit: "Shared, recoloured." };
    expect(() => checkOneColorListings([credited], icons)).not.toThrow();
    expect(() => checkOneColorListings([{ ...full, oneColor: shape("icons/free.svg") }], icons)).not.toThrow();
    // A devicon plain file isn't looked up in Simple Icons' data.
    const plain = { source: "devicon", file: "icons/shared.svg", gitBlob: "a".repeat(40) };
    expect(() => checkOneColorListings([{ ...full, oneColor: plain }], icons)).not.toThrow();
  });

  test("a never-recolored logo has no one-color file it would never draw", () => {
    const full = { ...logo(icon(PATH)), source: "devicon", color: "own" };
    const oneColor = { source: "simple-icons", file: "icons/example.svg", gitBlob: "a".repeat(40) };
    expect(() => checkEntry({ ...full, neverRecolor: "its licence", oneColor }, SOURCES)).toThrow(
      "has a oneColor it would never draw",
    );
  });

  test("finds a Simple Icons file by its title, as Simple Icons names its files", () => {
    expect(["C++", ".NET", "GNU Emacs", "fish shell", "NixOS", "Pokémon", "Ťřá & Co"].map(simpleIconsSlug)).toEqual([
      "cplusplus",
      "dotnet",
      "gnuemacs",
      "fishshell",
      "nixos",
      "pokemon",
      "traandco",
    ]);
  });

  test("takes its ids' prefix from its file's name", () => {
    expect(prefixOf(logo(icon(PATH), { file: "icons/python/python-original.svg" }))).toBe("logo-python-original-");
    expect(prefixOf(logo(icon(PATH), { file: "logo/language-icons/csharp-72.svg" }))).toBe("logo-csharp-72-");
  });
});

describe("the generated module", () => {
  const withIds: Extract<Art, { kind: "full" }> = {
    kind: "full",
    size: 24,
    nodes: [["linearGradient", { id: "logo-example-a" }, []]],
    onLight: true,
    onDark: true,
    colors: [],
    shape: { size: 24, nodes: [] },
  };

  test("refuses a language with two logos, a logo with no art, and ids that could meet in one card", () => {
    const one = logo(icon(PATH));
    const art = new Map<string, Art>([["Example", { kind: "path", path: PATH }]]);
    expect(() => logosModule(SOURCES, [one, { ...one }], art)).toThrow("Example has two logos");
    expect(() => logosModule(SOURCES, [{ ...one, brand: "Missing" }], art)).toThrow("no art for Missing");
    const ids = new Map<string, Art>([
      ["Example", withIds],
      ["Other", withIds],
    ]);
    const twin = { ...one, brand: "Other", languages: ["Other language"] };
    expect(() => logosModule(SOURCES, [one, twin], ids)).toThrow("share a prefix with another logo's");
    // Different prefixes that nest can still give the same id.
    const nested = new Map<string, Art>([
      ["Example", { ...withIds, nodes: [["linearGradient", { id: "logo-r-original-a" }, []]] }],
      ["Other", { ...withIds, nodes: [["linearGradient", { id: "logo-r-original-a" }, []]] }],
    ]);
    const r = { ...one, file: "icons/r.svg" };
    const rOriginal = { ...twin, file: "icons/r-original.svg" };
    expect(() => logosModule(SOURCES, [r, rOriginal], nested)).toThrow("is another logo's too");
    expect(() => logosModule(SOURCES, [{ ...one, languages: ["A", "B"] }], ids)).toThrow(
      "can stand for one language only",
    );
  });

  test("holds exactly the manifest's languages, color rules, credits and marks", () => {
    const fields = (l: { brand: string; color: string; credit?: string; mark?: string }) => ({
      brand: l.brand,
      color: l.color,
      credit: l.credit,
      mark: l.mark,
    });
    const expected = Object.fromEntries(LOGOS.flatMap((l) => l.languages.map((language) => [language, fields(l)])));
    const actual = Object.fromEntries(Object.entries(LANGUAGE_LOGOS).map(([language, l]) => [language, fields(l)]));
    expect(actual).toEqual(expected);
  });

  test("each full-color logo is drawn in both modes, unless the manifest's `only` keeps it to one", () => {
    for (const l of Object.values(LANGUAGE_LOGOS)) {
      if (l.color !== "own") continue;
      const only = LOGOS.find((m) => m.brand === l.brand)?.only;
      expect([l.brand, l.onLight, l.onDark]).toEqual([l.brand, only !== "dark", only !== "light"]);
    }
  });

  test("gives every full-color logo a one-color shape with no colors of its own", () => {
    const PAINTED = (key: string, value: string) =>
      (key === "fill" && value !== "none") || key === "id" || /color|opacity/.test(key);
    const colorsIn = (nodes: readonly LogoNode[]): string[] =>
      nodes.flatMap(([, attributes, children]) => [
        ...Object.entries(attributes).flatMap(([k, v]) => (PAINTED(k, v) ? [k] : [])),
        ...colorsIn(children),
      ]);
    for (const l of Object.values(LANGUAGE_LOGOS)) {
      if (l.color !== "own") continue;
      expect([l.brand, l.shape.nodes.length > 0, colorsIn(l.shape.nodes)]).toEqual([l.brand, true, []]);
    }
  });

  test("is what the script writes from the manifest and the art it holds", async () => {
    const generated = await Bun.file(new URL("../src/cards/language-logos.ts", import.meta.url)).text();
    const art = new Map<string, Art>(
      LOGOS.map((l) => {
        const drawn = LANGUAGE_LOGOS[l.languages[0] ?? ""];
        if (drawn === undefined) throw new Error(`no logo for ${l.brand}`);
        return [
          l.brand,
          drawn.color === "own"
            ? {
                kind: "full",
                size: drawn.size,
                nodes: drawn.art,
                onLight: drawn.onLight,
                onDark: drawn.onDark,
                colors: drawn.colors,
                shape: drawn.shape,
              }
            : { kind: "path", path: drawn.path },
        ];
      }),
    );
    expect(logosModule(SOURCES, LOGOS, art)).toBe(generated);
  });
});

describe("the credits", () => {
  const licenseFiles = [
    { repository: "https://github.com/example/logo", commit: "a".repeat(40), path: "LICENSE", gitBlob: "b".repeat(40) },
  ];
  const sample: ManifestLogo = {
    ...logo(icon(PATH)),
    credit: "Example logo, by Someone, CC BY 4.0.",
    licenseFiles,
    ownerRule: "at least 24 px tall.",
  };
  const full: ManifestLogo = {
    ...logo(icon(PATH)),
    brand: "Full",
    languages: ["Full"],
    source: "devicon",
    color: "own",
    credit: "Full logo, CC BY 4.0.",
    oneColor: { source: "simple-icons", file: "icons/full.svg", gitBlob: "c".repeat(40) },
    oneColorCredit: "Full logo, CC BY 4.0, in one color as Simple Icons draws it; recoloured.",
  };
  const plain: ManifestLogo = {
    ...full,
    brand: "Plain",
    languages: ["Plain"],
    oneColor: { source: "devicon", file: "icons/plain/plain-plain.svg", gitBlob: "d".repeat(40) },
    oneColorCredit: "Plain logo, recoloured.",
  };
  const text = creditsText({ "simple-icons": SOURCES["simple-icons"] as Source }, "2026-12-04", [sample, full, plain], {
    sources: new Map([["simple-icons", "SOURCE LICENCE TEXT"]]),
    notices: new Map([["b".repeat(40), "NOTICE TEXT"]]),
    listed: new Map([["Example", "CC-BY-SA-4.0"]]),
    listedFiles: new Map([["icons/full.svg", "CC-BY-4.0"]]),
  });

  test("list each logo with its licence as found, what Simple Icons lists, its credit and where its licence text is", () => {
    expect(text).toContain(
      [
        "Example (Example), from simple-icons",
        "  Licence, as found: none found",
        "  Simple Icons lists: CC-BY-SA-4.0",
        "  Credit: Example logo, by Someone, CC BY 4.0.",
        "  Drawn despite the owner's rule: at least 24 px tall.",
        `  Licence text below: https://github.com/example/logo/blob/${"a".repeat(40)}/LICENSE`,
      ].join("\n"),
    );
    expect(text).toContain("as checked on 2026-12-04.");
  });

  test("list a devicon one-color version without a Simple Icons listing", () => {
    const entry = text.slice(text.indexOf("Plain (Plain)"), text.indexOf("\n\n", text.indexOf("Plain (Plain)")));
    expect(entry).toContain("  One-color version: devicon/icons/plain/plain-plain.svg");
    expect(entry).not.toContain("Simple Icons lists for it");
  });

  test("list a one-color version with what Simple Icons lists for it and the credit a card carries when drawing it", () => {
    expect(text).toContain(
      [
        "  Credit: Full logo, CC BY 4.0.",
        "  One-color version: simple-icons/icons/full.svg",
        "  Simple Icons lists for it: CC-BY-4.0",
        "  Credit when drawn in one color: Full logo, CC BY 4.0, in one color as Simple Icons draws it; recoloured.",
      ].join("\n"),
    );
  });

  test("carry each source's licence and each logo's licence text, each in its own section", () => {
    const sections = text.split(`\n${"-".repeat(80)}\n`);
    expect(
      sections.some(
        (section) =>
          section.includes(`simple-icons ${SOURCES["simple-icons"]?.release}`) &&
          section.includes("SOURCE LICENCE TEXT"),
      ),
    ).toBe(true);
    expect(
      sections.some(
        (section) =>
          section.includes("Example logo: https://github.com/example/logo/blob/") && section.includes("NOTICE TEXT"),
      ),
    ).toBe(true);
  });

  test("LOGO-CREDITS.txt holds every logo, credit and licence file, and each source's licence", async () => {
    const written = await Bun.file(new URL("../logos/LOGO-CREDITS.txt", import.meta.url)).text();
    for (const l of LOGOS) {
      expect(written).toContain(`${l.brand} (${l.languages.join(", ")}), from ${l.source}`);
      if (l.credit !== undefined) expect(written).toContain(l.credit);
      if (l.oneColorCredit !== undefined)
        expect(written).toContain(`  Credit when drawn in one color: ${l.oneColorCredit}`);
      if (l.neverRecolor !== undefined) {
        expect(written).toContain(`  Never recolored (the three-dot mark is drawn instead): ${l.neverRecolor}`);
      }
      if (l.ownerRule !== undefined) expect(written).toContain(`  Drawn despite the owner's rule: ${l.ownerRule}`);
      for (const f of l.licenseFiles ?? []) expect(written).toContain(`${f.repository}/blob/${f.commit}/${f.path}\n\n`);
    }
    for (const [name, s] of Object.entries(SOURCES)) expect(written).toContain(`${name} ${s.release} (${s.repository}`);
    expect(written).toContain("CC0 1.0 Universal");
    expect(written).toContain("Permission is hereby granted, free of charge");
    expect(written).toContain("  Simple Icons lists: CC-BY-SA-4.0");
  });
});
