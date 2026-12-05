import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type SplitFigures, type SplitSide, shares, splitCard } from "./split.tsx";

const FONTS = new URL("../../fonts/", import.meta.url);

const PUBLIC_HOURS = [1, 0, 0, 0, 0, 0, 0, 1, 2, 5, 6, 6, 4, 5, 6, 5, 4, 3, 4, 7, 9, 10, 6, 3];
// A tie: 10 am, 2 pm, 3 pm and 9 pm all have 4.
const PRIVATE_HOURS = [1, 1, 0, 0, 0, 0, 0, 0, 2, 3, 4, 3, 2, 3, 4, 4, 3, 3, 2, 2, 3, 4, 3, 1];

const SPLIT: SplitFigures = {
  public: {
    commits: 796,
    lines: 64100,
    prsMerged: 71,
    reviews: 98,
    topLanguage: "TypeScript",
    byHour: PUBLIC_HOURS,
    busiestHours: [21],
  },
  private: {
    commits: 488,
    lines: 52300,
    prsMerged: 17,
    reviews: 43,
    topLanguage: "Go",
    byHour: PRIVATE_HOURS,
    busiestHours: [10, 14, 15, 21],
  },
  timezone: "America/New_York",
  repos: { public: 9, private: 3 },
};

const NONE: SplitSide = {
  commits: 0,
  lines: 0,
  prsMerged: 0,
  reviews: 0,
  topLanguage: undefined,
  byHour: Array(24).fill(0),
  busiestHours: [],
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

// The longest top language a card can show, and a year all on one side.
const LONGEST = { ...SPLIT, public: { ...SPLIT.public, topLanguage: "Jupyter Notebook" } };
const ALL_PUBLIC = { ...SPLIT, private: NONE };
const ALL_PRIVATE = { ...SPLIT, public: NONE };

describe.each([
  ["a usual year", SPLIT],
  ["the longest top language", LONGEST],
  ["a year all public", ALL_PUBLIC],
  ["a year all private", ALL_PRIVATE],
] as const)("the Split card, %s", (_, figures) => {
  test.each(cases)(
    "%s layout, %s, %s: passes the card check, and every line fits uncut",
    async (layout, preset, width) => {
      const card = await renderCard(splitCard(figures, { layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
        expect([line.text, line.text.endsWith("…")]).toEqual([line.text, false]);
      }
    },
  );
});

describe("the Split card", () => {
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

  test("says both sides in words: the share, each figure, each hour with its busiest, the zone and what isn't split", async () => {
    const { alt } = await renderCard(splitCard(SPLIT, look("signal")), FONTS);
    expect(
      alt.startsWith("Public and private, past year: 62% of commits in public repos, 796 public and 488 private."),
    ).toBe(true);
    for (const said of [
      "Lines changed: 64,100 public, 52,300 private.",
      "PRs merged: 71 public, 17 private.",
      "Reviews given: 98 public, 43 private.",
      "Top language: TypeScript public, Go private.",
      "Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0,",
      "Private commits by hour, busiest 10 am, 2 pm, 3 pm and 9 pm: 12 am 1,",
      "Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.",
    ]) {
      expect(alt).toContain(said);
    }
  });

  test("the shares add up to 100: the private share is what's left of the rounded public one", () => {
    // 5 public and 3 private would round to 63% and 38%.
    expect(shares(5, 3)).toEqual(["63%", "37%"]);
    expect(shares(796, 488)).toEqual(["62%", "38%"]);
    expect(shares(10, 0)).toEqual(["100%", "0%"]);
    expect(shares(0, 10)).toEqual(["0%", "100%"]);
    // A side with some commits that rounds to none still shows it has some.
    expect(shares(1000, 1)).toEqual(["100%", "<1%"]);
    expect(shares(0, 0)).toEqual(["—", "—"]);
  });

  test("public filled, private outlined, in the bar and the hour charts alike", async () => {
    const { svg } = await renderCard(splitCard(SPLIT, look("signal")), FONTS);
    expect(svg).toMatch(/<rect class="fill-accent" x="0" width="[0-9.]+" height="8"/);
    expect(svg).toContain('<path class="stroke-text-muted" fill="none"');
    // 24 public columns: 6 empty stubs, 1 in play, the other 17 filled in the accent; private: outlines, 4 in play.
    expect(svg.match(/<rect class="fill-accent" x="[0-9.]+" y=/g)?.length).toBe(17);
    expect(svg.match(/<rect class="fill-play"/g)?.length).toBe(1);
    expect(svg.match(/<rect class="stroke-play" fill="none"/g)?.length).toBe(4);
    expect((svg.match(/<rect class="stroke-text-muted" fill="none"/g)?.length ?? 0) > 10).toBe(true);
  });

  test("each hour chart names its busiest hours in its label, a tie of more than two counted", async () => {
    const texts = (await drawnLines((await renderCard(splitCard(SPLIT, look("signal", "wide")), FONTS)).svg)).map(
      (l) => l.text,
    );
    expect(texts).toContain("PUBLIC BY HOUR · BUSIEST 9 PM");
    expect(texts).toContain("PRIVATE BY HOUR · BUSIEST 10 AM, 2 PM +2");
  });

  test("Instrument and Ledger show the commits on each side and the public share", async () => {
    for (const layout of ["instrument", "ledger"] as const) {
      for (const width of CARD_WIDTHS) {
        const texts = (await drawnLines((await renderCard(splitCard(SPLIT, look(layout, width)), FONTS)).svg)).map(
          (l) => l.text,
        );
        for (const t of ["Public commits", "Private commits", "Public share", "62%", "PUBLIC", "PRIVATE"]) {
          expect([layout, width, t, texts.includes(t)]).toEqual([layout, width, t, true]);
        }
      }
    }
  });

  test("a year all public: 100%, 0% private, one bar segment, and no private highlight", async () => {
    const card = await renderCard(splitCard(ALL_PUBLIC, look("signal")), FONTS);
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    expect(texts).toEqual(
      expect.arrayContaining(["100%", "of commits public · 0% private", "Public 796", "Private 0"]),
    );
    expect(card.svg).not.toContain('class="stroke-play"');
    expect(texts).toContain("PRIVATE BY HOUR");
  });

  test("a year all private: 0%, 100% private, the outlined segment alone, and no public highlight", async () => {
    const card = await renderCard(splitCard(ALL_PRIVATE, look("signal")), FONTS);
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    expect(texts).toEqual(
      expect.arrayContaining(["0%", "of commits public · 100% private", "Public 0", "Private 488"]),
    );
    expect(card.svg).not.toMatch(/<rect class="fill-(accent|play)" x=/);
    expect(card.svg).toContain('class="stroke-play" fill="none" stroke-width="2"');
    expect(texts).toContain("PUBLIC BY HOUR");
  });

  test("a year with no commits draws dashes, an empty bar, no highlight, and says so", async () => {
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(
        splitCard({ public: NONE, private: NONE, timezone: undefined, repos: { public: 0 } }, look(layout)),
        FONTS,
      );
      expect(card.svg).toMatch(/<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5"/);
      expect(card.svg).not.toMatch(/<rect class="fill-accent" x=/);
      expect(card.svg).not.toMatch(/class="(fill|stroke)-play"/);
      expect(card.alt.startsWith("Public and private, past year: no commits in the past year.")).toBe(true);
      expect(card.alt).toContain("Top language: none public, none private.");
      expect(card.alt).toContain("Public commits by hour: 12 am 0,");
      expect(card.alt).toContain("Hours in UTC (no time zone set)");
    }
  });
});
