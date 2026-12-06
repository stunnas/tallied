import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { renderCard } from "../card/render.tsx";
import { GALLERY_CARDS, galleryFiles, galleryReadme, gallerySections } from "./gallery.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const EXAMPLES = new URL("../../../../examples/", import.meta.url).pathname;

/** Every file under a folder, as paths relative to it. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();
}

describe("the examples gallery", () => {
  test("lists every card in every layout, every preset, both modes and the language options, at both widths", () => {
    const paths = galleryFiles().map((file) => file.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(GALLERY_CARDS.map((card) => card.file)).toEqual([
      "profile",
      "languages",
      "activity",
      "rhythm",
      "pull-requests",
      "commit-style",
      "projects",
      "split",
    ]);
    expect(paths).toContain("layouts/ledger/split-narrow.svg");
    expect(paths).toContain("presets/high-contrast.svg");
    expect(paths).toContain("modes/dark-narrow.svg");
    expect(paths).toContain("languages/squares.svg");
    expect(gallerySections().length).toBe(6);
  });

  test("examples/ holds exactly what bun run examples writes, so it never goes out of date", async () => {
    const alts = new Map<string, string>();
    for (const file of galleryFiles()) {
      const card = await renderCard(file.spec, FONTS);
      alts.set(file.path, card.alt);
      expect([file.path, readFileSync(join(EXAMPLES, file.path), "utf8") === card.svg]).toEqual([file.path, true]);
    }
    expect(readFileSync(join(EXAMPLES, "README.md"), "utf8")).toBe(galleryReadme(alts));
    expect(filesUnder(EXAMPLES)).toEqual([...alts.keys(), "README.md"].sort());
  });

  test("the README escapes alt text and refuses a file it has no alt text for", () => {
    const alts = new Map(galleryFiles().map((file) => [file.path, 'a "quoted" <card> & more']));
    expect(galleryReadme(alts)).toContain('alt="a &quot;quoted&quot; &lt;card&gt; &amp; more"');
    expect(() => galleryReadme(new Map())).toThrow("No alt text for layouts/signal/profile.svg");
  });
});
