import { describe, expect, test } from "bun:test";
import manifest from "../logos/language-logos.json" with { type: "json" };
import { LANGUAGE_LOGOS } from "../src/cards/language-logos.ts";
import { gitBlobId } from "./font-manifest.ts";
import { creditsText, logoPath, logosModule, type ManifestLogo } from "./language-logos.ts";

const PATH = "M0 0h24v24H0z";
const icon = (path: string, title = "Example") =>
  new TextEncoder().encode(
    `<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>${title}</title><path d="${path}"/></svg>`,
  );
const logo = (bytes: Uint8Array, extra: Partial<ManifestLogo> = {}): ManifestLogo => ({
  brand: "Example",
  slug: "example",
  gitBlob: gitBlobId(bytes),
  languages: ["Example"],
  color: "chart",
  ...extra,
});

describe("reading a Simple Icons file", () => {
  test("takes its one path when the blob ID matches", () => {
    const bytes = icon(PATH);
    expect(logoPath(logo(bytes), bytes)).toBe(PATH);
  });

  test("refuses a file whose blob ID isn't the pinned one", () => {
    const bytes = icon(PATH);
    expect(() => logoPath(logo(bytes, { gitBlob: "0".repeat(40) }), bytes)).toThrow("not the pinned");
  });

  test("refuses anything but one path of path data on the 24 grid", () => {
    for (const bytes of [
      new TextEncoder().encode(
        `<svg role="img" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="${PATH}"/></svg>`,
      ),
      new TextEncoder().encode(
        `<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>x</title><path d="${PATH}"/><path d="${PATH}"/></svg>`,
      ),
      icon('M0 0" onload="x'),
      icon("url(#a)"),
    ]) {
      expect(() => logoPath(logo(bytes), bytes)).toThrow();
    }
  });

  test("refuses a slug or blob ID that isn't one", () => {
    const bytes = icon(PATH);
    expect(() => logoPath(logo(bytes, { slug: "../x" }), bytes)).toThrow("isn't a Simple Icons slug");
    expect(() => logoPath(logo(bytes, { gitBlob: "abc" }), bytes)).toThrow("isn't a SHA");
  });
});

describe("the generated module", () => {
  test("refuses a language with two logos and a color rule it doesn't know", () => {
    const paths = new Map([
      ["example", PATH],
      ["other", PATH],
    ]);
    const one = logo(icon(PATH));
    expect(() => logosModule([one, { ...one, slug: "other" }], paths)).toThrow("Example has two logos");
    expect(() => logosModule([{ ...one, color: "brand" }], paths)).toThrow("isn't chart or mono");
  });

  test("holds exactly the manifest's languages, colors and credits", () => {
    const expected = Object.fromEntries(
      (manifest.logos as readonly ManifestLogo[]).flatMap((l) =>
        l.languages.map((language) => [language, { brand: l.brand, color: l.color, credit: l.credit }]),
      ),
    );
    const actual = Object.fromEntries(
      Object.entries(LANGUAGE_LOGOS).map(([language, l]) => [
        language,
        { brand: l.brand, color: l.color, credit: l.credit },
      ]),
    );
    expect(actual).toEqual(expected as typeof actual);
    expect(Object.keys(LANGUAGE_LOGOS)).toHaveLength(61);
  });

  test("is what the script writes from the manifest and the paths it holds", async () => {
    const generated = await Bun.file(new URL("../src/cards/language-logos.ts", import.meta.url)).text();
    const bySlug = new Map(
      (manifest.logos as readonly ManifestLogo[]).map((l) => [
        l.slug,
        LANGUAGE_LOGOS[l.languages[0] ?? ""]?.path ?? "",
      ]),
    );
    expect(logosModule(manifest.logos as readonly ManifestLogo[], bySlug)).toBe(generated);
  });

  test("LOGO-CREDITS.txt is what the script writes, with every credit and Simple Icons' CC0", async () => {
    const written = await Bun.file(new URL("../logos/LOGO-CREDITS.txt", import.meta.url)).text();
    const cc0 = written.slice(written.indexOf("# CC0 1.0 Universal"));
    expect(creditsText(manifest.logos, cc0)).toBe(written);
    for (const l of manifest.logos as readonly ManifestLogo[])
      if (l.credit !== undefined) expect(written).toContain(l.credit);
  });
});
