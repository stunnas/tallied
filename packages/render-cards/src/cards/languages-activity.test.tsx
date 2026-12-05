import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type ActivityFigures, activityCard } from "./activity.tsx";
import { LANGUAGE_LOGOS } from "./language-logos.ts";
import { type LanguagesFigures, languagesCard } from "./languages.tsx";
import { compact } from "./shared/words.ts";

const FONTS = new URL("../../fonts/", import.meta.url);

const LANGUAGES: LanguagesFigures = {
  languages: [
    { name: "TypeScript", share: 0.46, lines: 84_200 },
    { name: "Rust", share: 0.21, lines: 38_500 },
    { name: "Go", share: 0.12, lines: 22_000 },
    { name: "Python", share: 0.09, lines: 16_500 },
    { name: "Other", share: 0.12, lines: 22_000 },
  ],
  count: 7,
  lines: 183_200,
};

/** 53 weeks from Monday 1 December 2025, their active days cycling 0 to 7. */
function weeks(days: (i: number) => number = (i) => i % 8): ActivityFigures["weeks"] {
  return Array.from({ length: 53 }, (_, i) => ({
    monday: new Date(Date.UTC(2025, 11, 1 + i * 7)).toISOString().slice(0, 10),
    activeDays: days(i),
  }));
}

const ACTIVITY: ActivityFigures = {
  streak: 23,
  longest: 41,
  activeDays: 214,
  weeks: weeks(),
  timezone: "America/New_York",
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

describe.each([
  ["languages", (l: CardLook) => languagesCard(LANGUAGES, l)],
  ["activity", (l: CardLook) => activityCard(ACTIVITY, l)],
] as const)("the %s card", (_, make) => {
  test.each(cases)("%s layout, %s, %s: passes the card check, and every line fits", async (layout, preset, width) => {
    const card = await renderCard(make({ layout, preset, mode: "auto", width }), FONTS);
    for (const line of await drawnLines(card.svg)) {
      expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
      expect([line.text, line.fallback]).toEqual([line.text, false]);
    }
  });

  test("says the same in every layout, and throws for a layout that isn't one", async () => {
    const alts = await Promise.all(
      CARD_LAYOUTS.map(async (layout) => (await renderCard(make(look(layout)), FONTS)).alt),
    );
    expect(new Set(alts).size).toBe(1);
    expect(() => make({ ...look("signal"), layout: "grid" } as unknown as CardLook)).toThrow(
      '"grid" isn\'t a card layout',
    );
  });
});

describe("the languages card", () => {
  test("says each language's share and lines in full in its alt text", async () => {
    const card = await renderCard(languagesCard(LANGUAGES, look("signal")), FONTS);
    expect(card.alt).toBe(
      "Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated and vendored files skipped.",
    );
  });

  test("leads with the top language's share, and names Other when it's the top", async () => {
    const lines = async (figures: LanguagesFigures) =>
      (await drawnLines((await renderCard(languagesCard(figures, look("signal")), FONTS)).svg)).map((l) => l.text);
    expect(await lines(LANGUAGES)).toContain("of lines changed were TypeScript");
    const other = { ...LANGUAGES, languages: [{ name: "Other", share: 1, lines: 10 }] };
    expect(await lines(other)).toContain("of lines changed were in other languages");
  });

  test("the table writes lines short and the share in its own column", async () => {
    const lines = (await drawnLines((await renderCard(languagesCard(LANGUAGES, look("signal")), FONTS)).svg)).map(
      (l) => l.text,
    );
    expect(lines).toEqual(expect.arrayContaining(["TypeScript", "46%", "84.2k lines", "Other", "22k lines"]));
  });

  test("a year with no lines changed draws an empty bar and no rows, in every layout", async () => {
    const empty = { languages: [], count: 0, lines: 0 };
    for (const layout of CARD_LAYOUTS) {
      for (const width of CARD_WIDTHS) {
        const card = await renderCard(languagesCard(empty, look(layout, width)), FONTS);
        expect(card.alt).toContain("by lines changed: none yet. 0 languages, 0 lines changed");
        expect(card.svg).not.toContain("language-bar");
        expect(card.svg).not.toContain("LANGUAGES");
      }
    }
  });

  test("a logo's credit travels with the card that draws it", async () => {
    const card = await renderCard(languagesCard(LANGUAGES, look("ledger")), FONTS);
    expect(card.svg).toContain("<metadata>");
    expect(LANGUAGE_LOGOS.Rust?.credit).toBeDefined();
  });

  test("Ledger shows each language's lines and share in its row, and wide sets totals beside languages", async () => {
    const narrow = await drawnLines((await renderCard(languagesCard(LANGUAGES, look("ledger")), FONTS)).svg);
    expect(narrow.map((l) => l.text)).toEqual(expect.arrayContaining(["LANGUAGES", "84.2k lines · 46%"]));
    const wide = await drawnLines((await renderCard(languagesCard(LANGUAGES, look("ledger", "wide")), FONTS)).svg);
    expect(wide.map((l) => l.text)).not.toContain("LANGUAGES");
  });
});

describe("the activity card", () => {
  test("says the streaks, active days and weeks in its alt text, and the time zone, or UTC when none is set", async () => {
    const card = await renderCard(activityCard(ACTIVITY, look("signal")), FONTS);
    expect(card.alt).toBe(
      "Activity, past year: current streak 23 days, longest 41 days; 214 active days, in 46 of 53 weeks. Each week is drawn as a tally of its active days. Days count in America/New_York.",
    );
    const utc = await renderCard(activityCard({ ...ACTIVITY, timezone: undefined }, look("signal")), FONTS);
    expect(utc.alt).toContain("Days count in UTC (no time zone set).");
    expect((await drawnLines(utc.svg)).map((l) => l.text)).toContain("214 active days · days in UTC");
  });

  test("draws each week as tally strokes, the fifth a gate, an idle week as a dot, and this week in play", async () => {
    const card = await renderCard(
      activityCard({ ...ACTIVITY, weeks: weeks((i) => (i === 52 ? 7 : i % 8)) }, look("signal")),
      FONTS,
    );
    const groups = [...card.svg.matchAll(/<g class="stroke-(accent|play)"[^>]*>(.*?)<\/g>/g)];
    // 53 weeks, 46 of them active (every eighth idle, the last one active): one stroke group each.
    expect(groups).toHaveLength(46);
    const strokes = (body: string) => body.match(/<line /g)?.length ?? 0;
    // Weeks 1 to 7 have 1 to 7 days: uprights only up to four, then the gate, then uprights past it.
    expect(groups.slice(0, 7).map(([, , body]) => strokes(body ?? ""))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(groups.slice(0, 7).map(([, , body]) => (body ?? "").includes('x1="1" y1="22" x2="17" y2="8"'))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(groups.at(-1)?.[1]).toBe("play");
    expect(groups.filter(([, color]) => color === "play")).toHaveLength(1);
    expect(card.svg.match(/<circle class="fill-border-subtle"/g)).toHaveLength(7);
  });

  test("labels each row of weeks with the month its first week starts in", async () => {
    const labels = async (width: CardLook["width"]) =>
      (await drawnLines((await renderCard(activityCard(ACTIVITY, look("instrument", width)), FONTS)).svg))
        .filter((l) => l.style === "label-mono" && l.text !== "tallied")
        .map((l) => l.text);
    // Fourteen weeks to a row narrow, from 1 December 2025; 27 wide.
    expect(await labels("narrow")).toEqual(["DEC", "MAR", "JUN", "SEP"]);
    expect(await labels("wide")).toEqual(["DEC", "JUN"]);
  });

  test("a glyph is never drawn larger than it was drawn, and never wider than its column", async () => {
    for (const width of CARD_WIDTHS) {
      const svg = (await renderCard(activityCard(ACTIVITY, look("signal", width)), FONTS)).svg;
      const scales = [...svg.matchAll(/\) scale\(([0-9.]+)\)"><g class="stroke-/g)].map((m) => Number(m[1]));
      expect(scales.length).toBeGreaterThan(0);
      for (const scale of scales) expect(scale).toBeLessThanOrEqual(1);
    }
  });

  test("a year with no activity draws every week as a dot and no strokes", async () => {
    const quiet = { streak: 0, longest: 0, activeDays: 0, weeks: weeks(() => 0), timezone: undefined };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(activityCard(quiet, look(layout)), FONTS);
      expect(card.svg).not.toContain('class="stroke-accent"');
      expect(card.svg.match(/<circle class="fill-border-subtle"/g)).toHaveLength(53);
      expect(card.alt).toContain("current streak 0 days, longest 0 days; 0 active days, in 0 of 53 weeks");
    }
  });

  test("one day reads in the singular", async () => {
    const one = { ...ACTIVITY, streak: 1, longest: 1, activeDays: 1 };
    const card = await renderCard(activityCard(one, look("signal")), FONTS);
    expect(card.alt).toContain("current streak 1 day, longest 1 day; 1 active day,");
  });
});

describe("compact counts", () => {
  test.each([
    [0, "0"],
    [999, "999"],
    [1000, "1k"],
    [84_200, "84.2k"],
    [999_949, "999.9k"],
    [999_960, "1M"],
    [1_250_000, "1.3M"],
  ])("%d is %s", (n, short) => {
    expect(compact(n)).toBe(short);
  });
});
