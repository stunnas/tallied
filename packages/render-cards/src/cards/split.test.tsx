import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type SplitFigures, splitCard } from "./split.tsx";

const FONTS = new URL("../../fonts/", import.meta.url);

const SPLIT: SplitFigures = {
  public: {
    commits: 796,
    lines: 64100,
    prsMerged: 71,
    reviews: 98,
    topLanguage: "TypeScript",
    byHour: [1, 0, 0, 0, 0, 0, 0, 1, 2, 5, 6, 6, 4, 5, 6, 5, 4, 3, 4, 7, 9, 10, 6, 3],
  },
  private: {
    commits: 488,
    lines: 52300,
    prsMerged: 17,
    reviews: 43,
    topLanguage: "Go",
    byHour: [1, 1, 0, 0, 0, 0, 0, 0, 2, 3, 4, 3, 2, 3, 4, 4, 3, 3, 2, 2, 3, 4, 3, 1],
  },
  timezone: "America/New_York",
  repos: { public: 9, private: 3 },
};

const look = (layout: CardLook["layout"], width: CardLook["width"] = "narrow"): CardLook => ({
  layout,
  preset: "signal",
  mode: "dark",
  width,
});

const cases = CARD_LAYOUTS.flatMap((layout) =>
  PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [layout, preset, width] as const)),
);

describe("the Split card", () => {
  test.each(cases)(
    "%s layout, %s, %s: passes the card check, and every line fits uncut",
    async (layout, preset, width) => {
      const card = await renderCard(splitCard(SPLIT, { layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
        expect([line.text, line.text.endsWith("…")]).toEqual([line.text, false]);
      }
    },
  );

  test("says the same in every layout, and throws for a layout that isn't one", async () => {
    const alts = await Promise.all(
      CARD_LAYOUTS.flatMap((layout) =>
        CARD_WIDTHS.map(async (width) => (await renderCard(splitCard(SPLIT, look(layout, width)), FONTS)).alt),
      ),
    );
    expect(new Set(alts).size).toBe(1);
    expect(() => splitCard(SPLIT, { ...look("signal"), layout: "grid" } as unknown as CardLook)).toThrow(
      '"grid" isn\'t a card layout',
    );
  });

  test("says both sides in words: the share, each figure, each hour, the zone and what isn't split", async () => {
    const { alt } = await renderCard(splitCard(SPLIT, look("signal")), FONTS);
    expect(
      alt.startsWith("Public and private, past year: 62% of commits in public repos, 796 public and 488 private."),
    ).toBe(true);
    for (const said of [
      "Lines changed: 64,100 public, 52,300 private.",
      "PRs merged: 71 public, 17 private.",
      "Reviews given: 98 public, 43 private.",
      "Top language: TypeScript public, Go private.",
      "Public commits by hour: 12 am 1, 1 am 0,",
      "Private commits by hour: 12 am 1, 1 am 1,",
      "Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.",
    ]) {
      expect(alt).toContain(said);
    }
  });

  test("draws the hero share, public filled and private outlined, the table and both hour charts", async () => {
    const { svg } = await renderCard(splitCard(SPLIT, look("signal")), FONTS);
    const texts = (await drawnLines(svg)).map((l) => l.text);
    for (const t of ["62%", "of commits public · 38% private", "Public 796", "Private 488", "PUBLIC", "PRIVATE"]) {
      expect(texts).toContain(t);
    }
    for (const t of ["Lines changed", "64.1k", "52.3k", "TypeScript", "Go", "PUBLIC BY HOUR", "PRIVATE BY HOUR"]) {
      expect(texts).toContain(t);
    }
    expect(svg).toMatch(/<rect class="fill-accent" x="0" width="[0-9.]+" height="8"/);
    expect(svg).toContain('<path class="stroke-text-muted" fill="none"');
    // The meta line breaks rather than cut: the zone and what isn't split both show.
    expect(texts.join(" ")).toContain("hours in America/New_York");
    expect(texts.join(" ")).toContain("sessions aren't split");
  });

  test("a year with no commits draws dashes, an empty bar, and says so", async () => {
    const none = { commits: 0, lines: 0, prsMerged: 0, reviews: 0, topLanguage: undefined, byHour: Array(24).fill(0) };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(
        splitCard({ public: none, private: none, timezone: undefined, repos: { public: 0 } }, look(layout)),
        FONTS,
      );
      expect(card.svg).toMatch(/<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5"/);
      expect(card.svg).not.toMatch(/<rect class="fill-accent" x=/);
      expect(card.alt.startsWith("Public and private, past year: no commits in the past year.")).toBe(true);
      expect(card.alt).toContain("Top language: none public, none private.");
      expect(card.alt).toContain("Hours in UTC (no time zone set)");
    }
  });
});
