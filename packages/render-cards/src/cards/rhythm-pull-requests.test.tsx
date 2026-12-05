import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type PullRequestsFigures, pullRequestsCard, spokenUpTo, upTo } from "./pull-requests.tsx";
import { duration, type RhythmFigures, rhythmCard } from "./rhythm.tsx";
import { clockHour } from "./shared/words.ts";

const FONTS = new URL("../../fonts/", import.meta.url);

const RHYTHM: RhythmFigures = {
  byHour: [2, 1, 0, 0, 0, 0, 0, 1, 4, 8, 10, 9, 6, 8, 10, 9, 7, 6, 6, 9, 12, 14, 9, 4],
  byWeekday: [40, 52, 46, 44, 30, 8, 7],
  busiestHour: 21,
  busiestWeekday: 1,
  sessions: 312,
  averageMinutes: 100,
  sessionGapMinutes: 120,
  timezone: "America/New_York",
};

const PRS: PullRequestsFigures = {
  opened: 96,
  merged: 88,
  closed: 5,
  mergeTime: { fromHours: 4, toHours: 24 },
  reviews: 141,
  commentsPerReview: 2.4,
  waitTime: { kind: "response", range: { fromHours: 0, toHours: 1 } },
  repos: { public: 6, private: 3 },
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
  ["rhythm", (l: CardLook) => rhythmCard(RHYTHM, l)],
  ["pull requests", (l: CardLook) => pullRequestsCard(PRS, l)],
] as const)("the %s card", (_, make) => {
  test.each(cases)(
    "%s layout, %s, %s: passes the card check, and every line fits uncut",
    async (layout, preset, width) => {
      const card = await renderCard(make({ layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
        // Nothing is cut: a cut line ends in an ellipsis.
        expect([line.text, line.text.endsWith("…")]).toEqual([line.text, false]);
      }
    },
  );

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

describe("the rhythm card", () => {
  test("says the busiest hour and day, the sessions, every hour and weekday, and the time zone in its alt text", async () => {
    const { alt } = await renderCard(rhythmCard(RHYTHM, look("signal")), FONTS);
    expect(alt).toContain(
      "busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session.",
    );
    expect(alt).toContain("9 pm 14, 10 pm 9");
    expect(alt).toContain("Tuesday 52");
    expect(alt).toContain("Times in America/New_York.");
  });

  test("leads with the busiest hour, the busiest day in its caption, and names the zone and the session gap", async () => {
    const lines = (await drawnLines((await renderCard(rhythmCard(RHYTHM, look("signal")), FONTS)).svg)).map(
      (line) => line.text,
    );
    expect(lines).toContain("9 pm");
    expect(lines).toContain("busiest hour · Tuesdays busiest day");
    expect(lines).toContain("In America/New_York · a gap over 2 h ends a session");
    expect(lines).toContain("Average session");
  });

  test("draws a column for each hour and weekday, the busiest in play, the largest full height, none as a stub", async () => {
    const { svg } = await renderCard(rhythmCard(RHYTHM, look("signal")), FONTS);
    const accent = svg.match(/<rect class="fill-accent" x=/g) ?? [];
    const play = [
      ...svg.matchAll(/<rect class="fill-play" x="[0-9.]+" y="[0-9.]+" width="[0-9.]+" height="([0-9.]+)"/g),
    ];
    const stubs = svg.match(/<rect class="fill-border-subtle" x=/g) ?? [];
    // 24 hours and 7 weekdays, five hours with no commits, the busiest hour and weekday in play, each full height.
    expect([accent.length, play.length, stubs.length]).toEqual([24 + 7 - 5 - 2, 2, 5]);
    expect(play.map((m) => m[1])).toEqual(["32", "32"]);
  });

  test("a column with a little is twice a stub's height, so it differs by shape where colors are close", async () => {
    const few = { ...RHYTHM, byHour: RHYTHM.byHour.map((n, hour) => (hour === 1 ? 1 : n * 100)) };
    for (const preset of ["high-contrast", "signal"] as const) {
      const { svg } = await renderCard(rhythmCard(few, { ...look("signal"), preset }), FONTS);
      const heights = [
        ...svg.matchAll(
          /<rect class="fill-(accent|border-subtle)" x="[0-9.]+" y="[0-9.]+" width="[0-9.]+" height="([0-9.]+)"/g,
        ),
      ];
      const stub = heights.filter((m) => m[1] === "border-subtle").map((m) => Number(m[2]));
      const least = Math.min(...heights.filter((m) => m[1] === "accent").map((m) => Number(m[2])));
      expect([new Set(stub).size, stub[0], least]).toEqual([1, 2, 4]);
      // Corners never more than half a column's height, so a stub stays a flat bar; a tall one takes RADIUS.sm.
      const corners = [
        ...svg.matchAll(
          /<rect class="fill-(accent|play|border-subtle)" x="[0-9.]+" y="[0-9.]+" width="[0-9.]+" height="([0-9.]+)" rx="([0-9.]+)"/g,
        ),
      ];
      expect(corners.length).toBe(31);
      // (The SVG writes numbers to three decimals, so allow for its rounding.)
      for (const [, , h, rx] of corners) expect(Number(rx)).toBeLessThanOrEqual(Number(h) / 2 + 0.001);
      expect(corners.some(([, , h, rx]) => h === "32" && rx === "4")).toBe(true);
    }
  });

  test("a year with no commits draws every column as a stub, a dash for the busiest hour, and says so", async () => {
    const empty: RhythmFigures = {
      ...RHYTHM,
      byHour: Array(24).fill(0),
      byWeekday: Array(7).fill(0),
      busiestHour: undefined,
      busiestWeekday: undefined,
      sessions: 0,
      averageMinutes: 0,
      timezone: undefined,
    };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(rhythmCard(empty, look(layout)), FONTS);
      expect(card.svg).not.toMatch(/class="fill-(accent|play)" x=/);
      expect(card.svg.match(/<rect class="fill-border-subtle" x=/g)).toHaveLength(24 + 7);
      expect(card.alt).toContain("Rhythm, past year: no commits; 0 sessions, 0 minutes on average;");
      expect(card.alt).toContain("Times in UTC (no time zone set).");
    }
    const lines = (await drawnLines((await renderCard(rhythmCard(empty, look("signal")), FONTS)).svg)).map(
      (line) => line.text,
    );
    expect(lines).toContain("—");
    expect(lines).toContain("no commits in the past year");
  });

  test('a meta line too long for the card breaks after its "·" onto a second line', async () => {
    const card = await renderCard(rhythmCard(RHYTHM, { ...look("signal"), preset: "matrix" }), FONTS);
    const lines = (await drawnLines(card.svg)).map((line) => line.text);
    expect(lines).toContain("In America/New_York");
    expect(lines).toContain("a gap over 2 h ends a session");
    expect(lines).not.toContain("In America/New_York · a gap over 2 h ends a session");
  });

  test("a gap that isn't whole hours, and an average of whole hours, are written and said as such", async () => {
    const card = await renderCard(
      rhythmCard({ ...RHYTHM, sessionGapMinutes: 90, averageMinutes: 60 }, look("signal", "wide")),
      FONTS,
    );
    expect((await drawnLines(card.svg)).map((line) => line.text)).toContain(
      "In America/New_York · a gap over 1 h 30 m ends a session",
    );
    expect(card.alt).toContain("312 sessions, 1 hour on average; a gap over 1 hour 30 minutes ends a session.");
  });

  test("writes an hour as a clock does, and a session's length in hours and minutes", () => {
    expect([0, 9, 12, 21].map(clockHour)).toEqual(["12 am", "9 am", "12 pm", "9 pm"]);
    expect([0, 45, 59.6, 60, 100, 119.6, 120.2].map((m) => duration(m))).toEqual([
      "0m",
      "45m",
      "1h",
      "1h",
      "1h 40m",
      "2h",
      "2h",
    ]);
    // Spaced, as the meta line writes the gap, rounded first so 119.6 minutes is 2 h, never "1 h 60 m".
    expect([90, 119.6, 120].map((m) => duration(m, true))).toEqual(["1 h 30 m", "2 h", "2 h"]);
  });
});

describe("the pull requests card", () => {
  test("says the PRs, the times, the reviews and the repos in its alt text", async () => {
    const { alt } = await renderCard(pullRequestsCard(PRS, look("signal")), FONTS);
    expect(alt).toBe(
      "Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.",
    );
  });

  test("a median time is the upper end of its range, or the start of the last range with a plus", () => {
    expect(
      [
        { fromHours: 0, toHours: 1 },
        { fromHours: 4, toHours: 24 },
        { fromHours: 24, toHours: 72 },
        { fromHours: 168, toHours: 720 },
        { fromHours: 720, toHours: undefined },
        undefined,
      ].map(upTo),
    ).toEqual(["< 1 h", "< 24 h", "< 3 d", "< 30 d", "30 d+", "—"]);
  });

  test("the alt text says a range in words a screen reader reads", () => {
    expect(
      [
        { fromHours: 0, toHours: 1 },
        { fromHours: 4, toHours: 24 },
        { fromHours: 24, toHours: 72 },
        { fromHours: 720, toHours: undefined },
        undefined,
      ].map(spokenUpTo),
    ).toEqual(["under 1 hour", "under 24 hours", "under 3 days", "30 days or more", "none"]);
  });

  test("wide Signal sets the four figures in a row, a long label breaking onto a second line", async () => {
    const lines = (await drawnLines((await renderCard(pullRequestsCard(PRS, look("signal", "wide")), FONTS)).svg)).map(
      (l) => l.text,
    );
    expect(lines).toContain("Median time to");
    expect(lines).toContain("merge");
    expect(lines).toContain("Reviews given");
  });

  test("a bar with one outcome is one segment across the whole bar, an outline round at both ends", async () => {
    const inner = CARD.widths.narrow - CARD.padding * 2;
    const merged = await renderCard(pullRequestsCard({ ...PRS, closed: 0 }, look("signal")), FONTS);
    expect(
      [...merged.svg.matchAll(/<rect class="fill-accent" x="([0-9.]+)" width="([0-9.]+)" height="8"/g)].map((m) => [
        m[1],
        m[2],
      ]),
    ).toEqual([["0", String(inner)]]);
    const closed = await renderCard(pullRequestsCard({ ...PRS, merged: 0 }, look("signal")), FONTS);
    // Inset by half the stroke, round at both ends: two arcs of half the inner height.
    const paths = [...closed.svg.matchAll(/<path class="stroke-text-muted" fill="none" stroke-width="1" d="([^"]+)"/g)];
    expect(paths).toHaveLength(1);
    const d = paths[0]?.[1] ?? "";
    expect(d.startsWith("M4 0.5")).toBe(true);
    expect(d.match(/A3.5 3.5/g)).toHaveLength(2);
    expect(d).toContain(`H${inner - 0.5 - 3.5}`);
  });

  test("the fourth figure is the first-review wait where published, else the user's review response", async () => {
    const texts = async (figures: PullRequestsFigures) =>
      (await drawnLines((await renderCard(pullRequestsCard(figures, look("signal")), FONTS)).svg)).map((l) => l.text);
    expect(await texts(PRS)).toContain("Median review response");
    const first = await texts({ ...PRS, waitTime: { kind: "firstReview", range: { fromHours: 1, toHours: 4 } } });
    expect(first).toContain("Median first review");
    expect(first).toContain("< 4 h");
    expect(first).not.toContain("Median review response");
  });

  test("the bar is merged filled then closed outlined, each its share, with a legend to match; Open isn't shown", async () => {
    const { svg } = await renderCard(pullRequestsCard(PRS, look("signal")), FONTS);
    const room = CARD.widths.narrow - CARD.padding * 2 - 2;
    const merged = [...svg.matchAll(/<rect class="fill-accent" x="0" width="([0-9.]+)" height="8"/g)].map((m) =>
      Number(m[1]),
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]).toBeCloseTo((room * 88) / 93, 1);
    // Closed outlined after the gap: square where it meets merged, round at the bar's end, so one arc.
    const d =
      [...svg.matchAll(/<path class="stroke-text-muted" fill="none" stroke-width="1" d="([^"]+)"/g)][0]?.[1] ?? "";
    const start = Number(/^M([0-9.]+) 0.5/.exec(d)?.[1]);
    expect(start).toBeCloseTo((merged[0] ?? 0) + 2 + 0.5, 2);
    expect(d.match(/A3.5 3.5/g)).toHaveLength(1);
    // The legend's swatches match: merged filled, closed outlined, 8 px each.
    expect(svg).toMatch(/<rect class="fill-accent" y="[0-9.]+" width="8" height="8"\/>/);
    expect(svg).toMatch(
      /<rect class="stroke-text-muted" fill="none" stroke-width="1" x="0.5" y="[0-9.]+" width="7" height="7"\/>/,
    );
    const lines = (await drawnLines(svg)).map((l) => l.text);
    expect(lines).toContain("Merged 88");
    expect(lines).toContain("Closed 5");
    expect(lines.some((l) => l.startsWith("Open"))).toBe(false);
  });

  test("a tiny share still shows: an outlined segment is at least 5 px, its round end's room, taken from the largest", async () => {
    const { svg } = await renderCard(pullRequestsCard({ ...PRS, merged: 2000, closed: 1 }, look("signal")), FONTS);
    const d = [
      ...svg.matchAll(/<path class="stroke-text-muted" fill="none" stroke-width="1" d="M([0-9.]+) 0.5H([0-9.]+)/g),
    ][0];
    const inner = CARD.widths.narrow - CARD.padding * 2;
    // The outline runs from its start to the bar's end: 5 px in all, half the bar's height and the stroke.
    expect(inner - (Number(d?.[1]) - 0.5)).toBeCloseTo(5, 2);
  });

  test("a year with no PRs draws an empty bar and dashes for the times, in every layout", async () => {
    const empty: PullRequestsFigures = {
      opened: 0,
      merged: 0,
      closed: 0,
      mergeTime: undefined,
      reviews: 0,
      commentsPerReview: 0,
      waitTime: { kind: "response", range: undefined },
      repos: { public: 1 },
    };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(pullRequestsCard(empty, look(layout)), FONTS);
      // An empty bar is an outline, with no segments.
      expect(card.svg).toMatch(
        /<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5" width="[0-9.]+" height="7"/,
      );
      // No bar segment, filled or outlined (a legend swatch has no x of its own, or sits lower).
      expect(card.svg).not.toMatch(/<rect class="fill-accent" x=/);
      expect(card.svg).not.toContain('<path class="stroke-text-muted"');
      expect(card.alt).toContain("0 merged of 0 opened");
      expect(card.alt).toContain("median time to merge none");
      expect(card.alt).toContain("Across 1 public repo, private work counted, not named.");
    }
  });

  test("one merged PR and one review read in the singular", async () => {
    const one = { ...PRS, merged: 1, opened: 1, closed: 0, reviews: 1, commentsPerReview: 3 };
    const card = await renderCard(pullRequestsCard(one, look("signal")), FONTS);
    expect(card.alt).toContain("1 review given, 3 comments per review");
    const once = await renderCard(pullRequestsCard({ ...one, commentsPerReview: 1 }, look("signal")), FONTS);
    expect(once.alt).toContain("1 review given, 1 comment per review");
    expect((await drawnLines(card.svg)).map((l) => l.text)).toContain("pull request merged · of 1 opened");
  });
});
