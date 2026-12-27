import { beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix, relative } from "node:path";
import { TROPHY_GUIDE } from "@tallied/core";
import { CARD_WIDTHS } from "../card/render.tsx";
import { PRESETS } from "../card/theme.ts";
import * as api from "../index.ts";
import {
  ACTIVITY,
  busiest,
  COMMIT_STYLE,
  LANGUAGES,
  PROFILE,
  PROJECTS,
  PULL_REQUESTS,
  RHYTHM,
  SPLIT,
  scaled,
} from "./figures.ts";
import { CARD_FOLDERS, GALLERY_CARDS, galleryFiles, gallerySections, settingsOf } from "./gallery.ts";
import { EXAMPLES_DIR, FONTS_DIR, galleryPages, OVERVIEW_TROPHIES, renderGallery } from "./pages.ts";
import { anchor, relativeTo } from "./shared.ts";
import { trophyFiles, trophyPages } from "./trophies.ts";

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

  test("draws every card in each layout, every preset in light and dark and again in one layout, and four language options, at both widths", () => {
    const paths = galleryFiles().map((file) => file.path);
    expect(new Set(paths).size).toBe(paths.length);
    const examples = gallerySections().reduce((count, section) => count + section.examples.length, 0);
    expect(paths.length).toBe(examples * CARD_WIDTHS.length);
    expect(paths).toContain("layouts/ledger/split-narrow.svg");
    expect(paths).toContain("presets/high-contrast/dark-narrow.svg");
    expect(paths).toContain("languages/recolored-logos.svg");
  });

  test("draws every preset in one layout too, each in light and dark, so only the preset differs", () => {
    const same = gallerySections().find((section) => section.folder === "same-layout")?.examples ?? [];
    expect(same.map((e) => e.path)).toEqual(
      PRESETS.flatMap((preset) => [`same-layout/${preset}/light`, `same-layout/${preset}/dark`]),
    );
    expect(new Set(same.map((e) => `${e.card.file} ${e.look.layout}`))).toEqual(new Set(["profile signal"]));
    // Each file is named for the look it's drawn in.
    expect(same.map((e) => `same-layout/${e.look.preset}/${e.look.mode}`)).toEqual(same.map((e) => e.path));
  });

  test("puts each trophy in a folder of its own, with its tile and its page, and an index that links each page", () => {
    const tiles = trophyFiles().map((file) => file.path);
    expect(tiles).toEqual(TROPHY_GUIDE.map((g) => `trophies/${g.id}/${g.id}.svg`));
    const pages = trophyPages(new Map(tiles.map((path) => [path, "alt"])));
    expect([...pages.keys()]).toEqual([
      "trophies/README.md",
      ...TROPHY_GUIDE.map((g) => `trophies/${g.id}/${g.id}.md`),
    ]);
    const index = pages.get("trophies/README.md") ?? "";
    for (const g of TROPHY_GUIDE) expect([g.id, index.includes(`](${g.id}/${g.id}.md)`)]).toEqual([g.id, true]);
    expect(index).toContain("[All examples](../README.md)");
    const page = (id: string) => pages.get(`trophies/${id}/${id}.md`) ?? "";
    expect(page("night-owl")).toContain('<img src="night-owl.svg"');
    expect(page("night-owl")).toContain("| 3 | 25 |");
    expect(page("night-owl")).toContain("[All trophies](../README.md)");
    // A page says how it's earned in full, though its tile draws the short line.
    expect(page("nine-to-five")).toContain("| How it's earned | 80% or more of commits on weekdays, 9 am to 5 pm |");
    expect(page("nine-to-five")).toContain("| Minimum | 10 commits or more |");
    expect(page("nine-to-five")).toContain("| Levels | One: earned or not |");
    expect(page("nine-to-five")).toContain('alt="Nine to Five trophy tile, earned"');
    expect(page("night-owl")).toContain("| Levels | Five, each a stroke in its tally |");
    expect(page("night-owl")).toContain("| Fact | Detail |");
    expect(page("night-owl")).toContain("| Card | Rhythm |");
    expect(page("well-reviewed")).toContain("| Counts only with | `firstReviewTimes: true` in `tallied.yml`");
    expect(page("long-gate")).toContain("| Counts only with | `timezone` set in `tallied.yml`");
    expect(page("nine-to-five")).not.toContain("## Levels");
    expect(page("full-tally")).toContain("| 5 | Every week the year touches (52 or 53) |");
    expect(page("tidy-history")).toContain("| 5 | 90% |");
    expect(page("well-reviewed")).toContain("`firstReviewTimes: true`");
    expect(page("starred")).toContain("| Reads | The stars as they are when the data file is made |");
    expect(() => trophyPages(new Map())).toThrow("No alt text for trophies/full-tally/full-tally.svg");
  });

  test("shows each example's settings, built from the look it draws", () => {
    expect(settingsOf({ layout: "ledger", preset: "ember", mode: "auto" })).toBe(
      "cards:\n  layout: ledger\n  preset: ember",
    );
    expect(settingsOf({ layout: "signal", preset: "matrix", mode: "dark", languageMarks: "square" })).toBe(
      "cards:\n  layout: signal\n  preset: matrix\n  mode: dark\n  languageMarks: square",
    );
    for (const section of gallerySections()) {
      for (const example of section.examples) {
        expect([example.path, example.yaml ?? section.yaml]).toEqual([example.path, settingsOf(example.look)]);
      }
    }
  });

  test("its figures agree across cards", () => {
    const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
    const commitsWithMerges = sum(RHYTHM.byHour);
    expect(sum(RHYTHM.byWeekday)).toBe(commitsWithMerges);
    expect(RHYTHM.byHour.map((_, h) => (SPLIT.public.byHour[h] ?? 0) + (SPLIT.private.byHour[h] ?? 0))).toEqual([
      ...RHYTHM.byHour,
    ]);
    expect(SPLIT.private.byHour.every((h) => h >= 0)).toBe(true);
    expect(PROFILE.languages).toEqual(LANGUAGES.languages.map(({ name, share }) => ({ name, share })));
    expect(SPLIT.public.commits + SPLIT.private.commits).toBe(PROFILE.commits);
    expect(COMMIT_STYLE.commits).toBe(PROFILE.commits);
    expect(commitsWithMerges).toBeGreaterThan(PROFILE.commits);
    expect(SPLIT.public.prsMerged + SPLIT.private.prsMerged).toBe(PROFILE.prsMerged);
    expect(PULL_REQUESTS.merged).toBe(PROFILE.prsMerged);
    expect(SPLIT.public.reviews + SPLIT.private.reviews).toBe(PROFILE.reviews);
    expect(PULL_REQUESTS.reviews).toBe(PROFILE.reviews);
    expect(SPLIT.public.lines + SPLIT.private.lines).toBe(LANGUAGES.lines);
    expect(sum(LANGUAGES.languages.map((l) => l.lines))).toBe(LANGUAGES.lines);
    if (!("reposActive" in PROJECTS)) throw new Error("The gallery's Projects figures are for the whole account");
    expect(PROJECTS.active + PROJECTS.quiet).toBe(PROJECTS.reposActive);
    if (!("repos" in PROFILE) || PROFILE.repos === undefined) throw new Error("The gallery's profile counts repos");
    expect(PROJECTS.reposActive).toBe(PROFILE.repos.public);
    expect(ACTIVITY.streak).toBe(PROFILE.streak);
    expect(ACTIVITY.activeDays).toBe(sum(ACTIVITY.weeks.map((w) => w.activeDays)));
    // The current streak is drawn: this week so far, after full weeks.
    const weeks = ACTIVITY.weeks.map((w) => w.activeDays);
    expect((weeks.at(-1) ?? 0) + 7 * 3).toBe(ACTIVITY.streak);
    expect(weeks.slice(-4, -1)).toEqual([7, 7, 7]);
  });

  test("scales a shape to an exact total, breaks ties toward the earlier index, and refuses an empty shape", () => {
    const out = scaled([2, 1, 0, 9, 4, 9], 1330);
    expect(out.reduce((a, b) => a + b, 0)).toBe(1330);
    expect(scaled([1, 1, 1], 10)).toEqual([4, 3, 3]);
    expect(() => scaled([0, 0], 10)).toThrow("positive sum");
    expect(busiest([1, 5, 2, 5])).toEqual([1, 3]);
    expect(busiest([0, 0])).toEqual([]);
  });

  test("refuses to write a path from a page in another folder", () => {
    expect(relativeTo("trophies", "trophies/night-owl/night-owl.svg")).toBe("night-owl/night-owl.svg");
    expect(relativeTo("", "presets/forest/light.svg")).toBe("presets/forest/light.svg");
    expect(() => relativeTo("trophies", "presets/forest/light.svg")).toThrow("isn't in trophies/");
  });

  test("every image and link on every page leads to a file the gallery writes", () => {
    const alts = new Map([...galleryFiles(), ...trophyFiles()].map((file) => [file.path, "alt"] as const));
    const pages = new Map([...galleryPages(alts), ...trophyPages(alts)]);
    const written = new Set([...alts.keys(), ...pages.keys()]);
    for (const [page, text] of pages) {
      const targets = [
        ...[...text.matchAll(/src="([^"]+)"/g)].map((m) => m[1] ?? ""),
        ...[...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1] ?? ""),
      ].filter((target) => !/^[a-z]+:/.test(target));
      // Each in-page link leads to one of the page's own headings.
      const headings = new Set([...text.matchAll(/^#+ (.+)$/gm)].map((m) => `#${anchor(m[1] ?? "")}`));
      for (const target of targets.filter((t) => t.startsWith("#"))) {
        expect([page, target, headings.has(target)]).toEqual([page, target, true]);
      }
      for (const target of targets.filter((t) => !t.startsWith("#"))) {
        const resolved = posix.normalize(posix.join(posix.dirname(page), target.split("#")[0] ?? ""));
        // The one link out of the gallery, from the overview only, is to the Tallied README.
        const ok = written.has(resolved) || (page === "README.md" && resolved === "../README.md");
        expect([page, target, ok]).toEqual([page, target, true]);
      }
    }
  });

  test("gives each card folder a page, wide then narrow, and the overview a few of each, narrow", () => {
    const alts = new Map(
      [...galleryFiles(), ...trophyFiles()].map((file) => [file.path, 'a "quoted" <card> & more'] as const),
    );
    const pages = galleryPages(alts);
    expect([...pages.keys()]).toEqual([
      "README.md",
      "layouts/README.md",
      "presets/README.md",
      "same-layout/README.md",
      "languages/README.md",
    ]);
    const presets = pages.get("presets/README.md") ?? "";
    // Paths are written from the page's own folder.
    expect(presets).toContain('<img src="ember/dark.svg" alt="Profile card, Ember preset, Ledger layout, dark, wide');
    expect(presets).toContain(
      'alt="Profile card, Ember preset, Ledger layout, dark, narrow (410 px), with the same figures."',
    );
    expect(presets).toContain("&lt;card&gt; &amp; more");
    expect(pages.get("layouts/README.md")).toContain('<img src="signal/profile.svg"');
    const overview = pages.get("README.md") ?? "";
    for (const folder of CARD_FOLDERS) expect(overview).toContain(`(${folder}/README.md)`);
    expect(overview).toContain("(trophies/README.md)");
    expect(overview).toContain('<img src="presets/synthwave/dark-narrow.svg"');
    expect(overview).toContain('align="top">');
    expect(overview).toContain('<img src="trophies/night-owl/night-owl.svg"');
    // Only narrow cards, and only the few it picks: three layouts, four presets, three presets in one layout, two
    // language options, the trophies.
    const cards = [...overview.matchAll(/src="((?:layouts|presets|same-layout|languages)\/[^"]*)"/g)].map(
      (m) => m[1] ?? "",
    );
    expect(cards.length).toBe(3 + 4 + 3 + 2);
    for (const src of cards) expect([src, src.endsWith("-narrow.svg")]).toEqual([src, true]);
    expect([...overview.matchAll(/src="trophies\//g)].length).toBe(OVERVIEW_TROPHIES.length);
    // Each row's caption names what it shows, in order.
    expect(overview).toContain("The Rhythm card, in order: Signal, Instrument, Ledger.");
    expect(overview).toContain(
      "In order: Synthwave dark, Forest light, Monochrome dark, Signal light, all in the Signal layout.",
    );
    expect(overview).toContain("In order: Deep Sea dark, Bubblegum light, Ember dark, all in the Signal layout.");
    // Both kinds of trophy: two with five levels and two with one.
    const levelled = OVERVIEW_TROPHIES.map((id) => TROPHY_GUIDE.find((g) => g.id === id)?.levels !== undefined);
    expect(levelled.filter(Boolean).length).toBe(2);
    expect(levelled.filter((l) => !l).length).toBe(2);
    // Each part's link names where it goes.
    expect(overview).toContain("[See all presets](presets/README.md)");
    // The presets page lists its presets, each with light and dark under it.
    expect(presets).toContain("- [Synthwave](#synthwave)");
    expect(presets).toContain("## Synthwave\n\n### Light");
    expect(() => galleryPages(new Map())).toThrow("No alt text for layouts/signal/rhythm.svg");
  });
});

describe("examples/ holds exactly what bun run examples writes", () => {
  let drawn: Awaited<ReturnType<typeof renderGallery>>;
  beforeAll(async () => {
    drawn = await renderGallery(FONTS_DIR);
  }, 120_000);

  // Every file the gallery writes, listed before drawing so each gets its own test.
  const paths = [
    ...galleryFiles().map((file) => file.path),
    ...trophyFiles().map((file) => file.path),
    ...galleryPages(new Map([...galleryFiles(), ...trophyFiles()].map((file) => [file.path, ""]))).keys(),
    ...trophyPages(new Map(trophyFiles().map((file) => [file.path, ""]))).keys(),
  ];

  test.each(paths)("%s", (path) => {
    expect(readFileSync(join(EXAMPLES_DIR, path), "utf8") === drawn.get(path)).toBe(true);
  });

  test("and nothing else", () => {
    expect([...drawn.keys()].sort()).toEqual([...paths].sort());
    expect(filesUnder(EXAMPLES_DIR)).toEqual([...paths].sort());
  });
});
