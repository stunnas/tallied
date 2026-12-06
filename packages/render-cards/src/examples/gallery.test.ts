import { beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { CARD_LAYOUTS } from "../card/render.tsx";
import { PRESETS } from "../card/theme.ts";
import * as api from "../index.ts";
import { busiest, scaled } from "./figures.ts";
import { GALLERY_CARDS, galleryFiles, galleryReadme, gallerySections, renderGallery } from "./gallery.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const EXAMPLES = join(import.meta.dir, "..", "..", "..", "..", "examples");

/** Files a desktop writes into a folder it opens, which git ignores: not part of the gallery. */
const DESKTOP_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

/** Every file under a folder, as forward-slash paths relative to it. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !DESKTOP_FILES.has(entry.name))
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

describe("the examples gallery's contents", () => {
  test("shows every card renderer render-cards exports", () => {
    const renderers = Object.entries(api)
      .filter(([name, value]) => name.endsWith("Card") && typeof value === "function")
      .filter(([name]) => name !== "renderCard" && name !== "checkCard")
      .map(([, value]) => value);
    expect(new Set<unknown>(GALLERY_CARDS.map((c) => c.renderer))).toEqual(new Set<unknown>(renderers));
  });

  test("draws every card in each layout, every preset in light and dark, and four language options, at both widths", () => {
    const paths = galleryFiles().map((file) => file.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.length).toBe(2 * (GALLERY_CARDS.length * CARD_LAYOUTS.length + PRESETS.length * 2 + 4));
    expect(paths).toContain("layouts/ledger/split-narrow.svg");
    expect(paths).toContain("presets/high-contrast-dark-narrow.svg");
    expect(paths).toContain("languages/recolored-logos.svg");
  });

  test("gives every example the settings for its look", () => {
    for (const section of gallerySections()) {
      for (const example of section.examples) {
        const yaml = `${section.yaml ?? ""}\n${example.yaml ?? ""}`;
        expect([example.path, yaml.includes(`preset: ${example.look.preset}`)]).toEqual([example.path, true]);
      }
    }
  });

  test("scales a shape to an exact total and keeps where it peaks", () => {
    const shape = [2, 1, 0, 9, 4, 9];
    const out = scaled(shape, 1330);
    expect(out.reduce((a, b) => a + b, 0)).toBe(1330);
    expect(busiest(out)).toEqual(busiest(shape));
    expect(scaled([1, 1, 1], 10)).toEqual([4, 3, 3]);
  });

  test("the README labels each image's look and width, escapes alt text, and refuses a card with none", () => {
    const alts = new Map(galleryFiles().map((file) => [file.path, 'a "quoted" <card> & more']));
    const readme = galleryReadme(alts);
    expect(readme).toContain(
      'alt="Profile card, Ember preset, Ledger layout, dark, wide (830 px). a &quot;quoted&quot;',
    );
    expect(readme).toContain(
      'alt="Profile card, Ember preset, Ledger layout, dark, narrow (410 px), with the same figures."',
    );
    expect(readme).toContain("&lt;card&gt; &amp; more");
    expect(() => galleryReadme(new Map())).toThrow("No alt text for layouts/signal/profile.svg");
  });
});

describe("examples/ holds exactly what bun run examples writes", () => {
  let drawn: Awaited<ReturnType<typeof renderGallery>>;
  beforeAll(async () => {
    drawn = await renderGallery(FONTS);
  }, 120_000);

  test.each(galleryFiles().map((file) => file.path))("%s", (path) => {
    expect(readFileSync(join(EXAMPLES, path), "utf8") === drawn.files.get(path)).toBe(true);
  });

  test("README.md", () => {
    expect(readFileSync(join(EXAMPLES, "README.md"), "utf8")).toBe(drawn.readme);
  });

  test("and nothing else", () => {
    expect(filesUnder(EXAMPLES)).toEqual([...drawn.files.keys(), "README.md"].sort());
  });
});
