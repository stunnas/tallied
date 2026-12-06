import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, colors, PRESETS, SPACE } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type ActivityFigures, activityCard } from "./activity.tsx";
import { LANGUAGE_LOGOS } from "./language-logos.ts";
import { type LanguagesFigures, languagesCard } from "./languages.tsx";
import { fitted } from "./shared/language-colors.ts";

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
    elsewhereDays: 0,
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
  [
    "activity, with contributions elsewhere,",
    (l: CardLook) =>
      activityCard(
        {
          ...ACTIVITY,
          weeks: ACTIVITY.weeks.map((week) => ({ ...week, elsewhereDays: Math.min(1, week.activeDays) })),
        },
        l,
      ),
  ],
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
  const lines = async (figures: LanguagesFigures, l: CardLook = look("signal")) =>
    (await drawnLines((await renderCard(languagesCard(figures, l), FONTS)).svg)).map((line) => line.text);

  test("says each language's share and lines in full in its alt text", async () => {
    const card = await renderCard(languagesCard(LANGUAGES, look("signal")), FONTS);
    expect(card.alt).toBe(
      "Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.",
    );
  });

  test("leads with the top language's share, and names Other when it's the top", async () => {
    expect(await lines(LANGUAGES)).toContain("of lines changed were TypeScript");
    const other = { ...LANGUAGES, languages: [{ name: "Other", share: 1, lines: 10 }] };
    expect(await lines(other)).toContain("of lines changed were in other languages");
    expect(await lines(other, look("instrument"))).toContain("Other languages");
  });

  test("the table writes lines short and the share in its own column", async () => {
    expect(await lines(LANGUAGES)).toEqual(
      expect.arrayContaining(["TypeScript", "46%", "84.2k lines", "Other", "22k lines"]),
    );
  });

  test("a language with no share is left out, and every row keeps its own language's lines", async () => {
    const languages = [
      { name: "TypeScript", share: 0.6, lines: 600 },
      { name: "Rust", share: 0, lines: 0 },
      { name: "Go", share: 0.4, lines: 400 },
    ];
    const card = await renderCard(languagesCard({ languages, count: 2, lines: 1000 }, look("ledger")), FONTS);
    expect(card.alt).toContain("TypeScript 60% (600 lines), Go 40% (400 lines).");
    const drawn = (await drawnLines(card.svg)).map((l) => l.text);
    expect(drawn).toEqual(expect.arrayContaining(["600 lines · 60%", "400 lines · 40%"]));
    expect(drawn).not.toContain("Rust");
  });

  test("one of each reads in the singular, and a share under half a percent is said as under 1%", async () => {
    const one = { languages: [{ name: "Other", share: 1, lines: 1 }], count: 1, lines: 1 };
    expect(await lines(one, look("instrument"))).toEqual(expect.arrayContaining(["Language", "1"]));
    expect(await lines(one, look("ledger"))).toContain("1 line · 100%");
    const tiny = {
      languages: [
        { name: "TypeScript", share: 0.996, lines: 996 },
        { name: "Rust", share: 0.004, lines: 4 },
      ],
      count: 2,
      lines: 1000,
    };
    const card = await renderCard(languagesCard(tiny, look("signal")), FONTS);
    expect(card.alt).toContain("Rust under 1% (4 lines)");
    expect((await drawnLines(card.svg)).map((l) => l.text)).toContain("<1%");
  });

  test("wide Instrument has a column for each figure, no more", async () => {
    const svg = (await renderCard(languagesCard(LANGUAGES, look("instrument", "wide")), FONTS)).svg;
    const xs = [...svg.matchAll(/<g transform="translate\(([0-9.]+) 0\)"><text class="t-caption fill-text-muted"/g)];
    expect(xs.map((m) => Math.round(Number(m[1])))).toEqual([0, 265, 529]);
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
    const credit = LANGUAGE_LOGOS.Rust?.credit ?? "missing";
    const card = await renderCard(languagesCard(LANGUAGES, look("ledger")), FONTS);
    expect(card.svg).toContain(`<metadata>${credit.replaceAll("&", "&amp;")}</metadata>`);
  });

  test("the table's marks are 16 px, as drawn", async () => {
    const svg = (await renderCard(languagesCard(LANGUAGES, look("signal")), FONTS)).svg;
    expect(svg).toMatch(
      /<g class="fill-chart-1" transform="translate\(0 [0-9.]+\) scale\(0\.6666666666666666\)"><path/,
    );
  });

  test("Ledger shows each language's lines and share in its row, and wide leaves the LANGUAGES label out", async () => {
    expect(await lines(LANGUAGES, look("ledger"))).toEqual(expect.arrayContaining(["LANGUAGES", "84.2k lines · 46%"]));
    expect(await lines(LANGUAGES, look("ledger", "wide"))).not.toContain("LANGUAGES");
  });
});

describe("the languages' colors and marks", () => {
  test("a logo a licence forbids recoloring is the three-dot mark where a card would recolor it, uncredited", async () => {
    const robot = LANGUAGE_LOGOS.RobotFramework;
    if (robot?.color !== "own" || robot.credit === undefined)
      throw new Error("Robot Framework is a credited own-color logo");
    const figures: LanguagesFigures = { ...LANGUAGES, languages: [{ name: "RobotFramework", share: 1, lines: 10 }] };
    const draw = async (extra: Partial<CardLook>) =>
      (await renderCard(languagesCard(figures, { ...look("signal"), ...extra }), FONTS)).svg;
    const own = await draw({});
    expect(own).toContain("RobotFramework®");
    expect(own).toContain(robot.credit);
    const picked = (
      await renderCard(
        languagesCard(
          {
            ...figures,
            languages: [{ name: "RobotFramework", share: 1, lines: 10, color: "#ff0000", colorChosen: true }],
          },
          look("signal"),
        ),
        FONTS,
      )
    ).svg;
    for (const svg of [
      picked,
      ...(await Promise.all(
        [{ preset: "monochrome" }, { languageLogos: "recolor" }].map((extra) => draw(extra as Partial<CardLook>)),
      )),
    ]) {
      expect(svg).toMatch(/<circle cx="5" cy="12" r="2.5"\/>/);
      expect(svg).not.toContain(robot.credit);
      expect(svg).not.toContain("RobotFramework®");
    }
  });

  test("a color tallied.yml picks reaches the card: its bar segment and its logo, tinted, take it", async () => {
    const figures: LanguagesFigures = {
      ...LANGUAGES,
      languages: [
        { name: "Java", share: 0.6, lines: 600, color: "#ff0000", colorChosen: true },
        { name: "Go", share: 0.4, lines: 400, color: "#00add8" },
      ],
    };
    const svg = (await renderCard(languagesCard(figures, { ...look("signal"), mode: "light" }), FONTS)).svg;
    // Java's class is the picked red, fitted; unpicked, it's Java's logo's own blue.
    const red = fitted("#ff0000", colors("signal", "light")["surface.card"], "light");
    expect(svg).toContain(`.fill-lang-1{fill:${red}}`);
    expect(svg).toMatch(/<rect class="fill-lang-1" x="0" /);
    expect(svg).toMatch(/<g class="fill-lang-1" transform="translate\(0 [0-9.]+\) scale\([0-9.]+\)">/);
    const java = LANGUAGE_LOGOS.Java;
    for (const [color] of java?.color === "own" ? java.colors : []) expect(svg).not.toContain(`fill="${color}"`);
    // The same figure without colorChosen is Java's own logo, in its own colors.
    const unpicked = { ...figures, languages: figures.languages.map(({ colorChosen: _, ...l }) => l) };
    const own = (await renderCard(languagesCard(unpicked, { ...look("signal"), mode: "light" }), FONTS)).svg;
    expect(own).not.toContain(`.fill-lang-1{fill:${red}}`);
    expect(own).toContain(`fill="${java?.color === "own" ? java.colors[0]?.[0] : ""}"`);
  });

  const COLORED: LanguagesFigures = {
    languages: [
      { name: "TypeScript", share: 0.4, lines: 400, color: "#3178c6" },
      { name: "Python", share: 0.25, lines: 250, color: "#3572a5" },
      { name: "GraphQL", share: 0.2, lines: 200, color: "#e10098" },
      { name: "Other", share: 0.15, lines: 150 },
    ],
    count: 4,
    lines: 1000,
  };
  const square = /<rect class="fill-[a-z0-9-]+" x="([0-9.]+)" y="[0-9.]+" width="8" height="8"\/>/g;
  const render = (
    extra: Partial<CardLook>,
    layout: CardLook["layout"] = "signal",
    width: CardLook["width"] = "narrow",
  ) => renderCard(languagesCard(COLORED, { ...look(layout, width), ...extra }), FONTS);

  test("each language's own color is written for both schemes on auto, and for one on a fixed card", async () => {
    const auto = (await render({ mode: "auto" })).svg;
    expect(auto).toMatch(
      /\.fill-lang-1\{fill:#3178c6\}.*@media \(prefers-color-scheme: dark\)\{[^@]*\.fill-lang-1\{fill:#3178c6\}/,
    );
    expect(auto).toContain('<rect class="fill-lang-1" x="0"');
    const light = (await render({ mode: "light" })).svg;
    expect(light.match(/\.fill-lang-1\{fill:#[0-9a-f]{6}\}/g)).toHaveLength(1);
  });

  test("no row ends with a square, whatever the colors: with logos, the logo is the mark", async () => {
    for (const extra of [{}, { languageColors: "preset" }] as const) {
      expect((await render(extra)).svg.match(square)).toBeNull();
    }
  });

  test("square marks replace every logo, with no square at the row's end and no logo credits", async () => {
    const card = await render({ languageMarks: "square" });
    expect(card.svg).not.toContain("<path d=");
    expect(card.svg).not.toContain("<metadata>");
    // One square mark per language, two-thirds of the 16 px table mark; none 8 px at a row's end.
    expect(
      card.svg.match(/<rect class="fill-[a-z0-9-]+" x="[0-9.]+" y="[0-9.]+" width="11" height="11"\/>/g),
    ).toHaveLength(4);
    expect(card.svg.match(square)).toBeNull();
    expect(card.alt).not.toContain("™");
  });

  test.each(CARD_LAYOUTS.flatMap((layout) => CARD_WIDTHS.map((width) => [layout, width] as const)))(
    "%s, %s: with the preset's colors and with square marks, every line still fits",
    async (layout, width) => {
      const long = {
        ...COLORED,
        languages: COLORED.languages.map((l) => (l.name === "GraphQL" ? { ...l, name: "Jupyter Notebook" } : l)),
      };
      for (const extra of [{ languageColors: "preset" }, { languageMarks: "square" }] as const) {
        const card = await renderCard(languagesCard(long, { ...look(layout, width), ...extra }), FONTS);
        for (const line of await drawnLines(card.svg)) {
          expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        }
      }
    },
  );
});

describe("the activity card", () => {
  const render = (figures: ActivityFigures, l: CardLook = look("signal")) =>
    renderCard(activityCard(figures, l), FONTS);

  test("says the streaks, active days, weeks and this week in its alt text, and the time zone, or UTC when none is set", async () => {
    const card = await render(ACTIVITY);
    expect(card.alt).toBe(
      "Activity, past year: current streak 23 days, longest 41 days; 214 active days, in 46 of 53 weeks. This week so far: 4 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.",
    );
    const utc = await render({ ...ACTIVITY, timezone: undefined });
    expect(utc.alt).toContain("Days count in UTC (no time zone set).");
    expect((await drawnLines(utc.svg)).map((l) => l.text)).toContain("214 active days · days in UTC");
  });

  test("draws each week as tally strokes, the fifth a gate, an idle week as a dot, and this week in play", async () => {
    const card = await render({ ...ACTIVITY, weeks: weeks((i) => (i === 52 ? 7 : i % 8)) });
    const groups = [...card.svg.matchAll(/<g class="stroke-(accent|play)"[^>]*>(.*?)<\/g>/g)];
    // 53 weeks, 46 of them active (every eighth idle, the last one active): one stroke group each.
    expect(groups).toHaveLength(46);
    const strokes = (body: string) => body.match(/<line /g)?.length ?? 0;
    const gate = 'x1="1" y1="22" x2="17" y2="8"';
    // Weeks 1 to 7 have 1 to 7 days: uprights only up to four, then the gate, then uprights past it.
    expect(groups.slice(0, 7).map(([, , body]) => strokes(body ?? ""))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(groups.slice(0, 7).map(([, , body]) => (body ?? "").includes(gate))).toEqual([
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
    // Seven idle weeks in the tally, and one more dot in the key.
    expect(card.svg.match(/<circle class="fill-text-muted"/g)).toHaveLength(8);
  });

  test("draws days active only elsewhere as dashed strokes after the week's read days, with a key entry and alt text", async () => {
    // Every week: 3 days the run read and 2 only elsewhere, so the 4th and 5th strokes (the gate) are dashed.
    const weeksElsewhere = weeks(() => 5).map((week) => ({ ...week, elsewhereDays: 2 }));
    const card = await render({ ...ACTIVITY, weeks: weeksElsewhere });
    const groups = [...card.svg.matchAll(/<g class="stroke-(accent|play)"[^>]*>(.*?)<\/g>/g)];
    expect(groups).toHaveLength(53);
    for (const [, , body] of groups) {
      const lines = (body ?? "").match(/<line [^>]*\/>/g) ?? [];
      expect(lines.map((line) => line.includes("stroke-dasharray"))).toEqual([false, false, false, true, true]);
    }
    expect((await drawnLines(card.svg)).map((l) => l.text)).toContain("Only in private repos no source reads");
    expect(card.alt).toContain("active only in private repos no source reads, drawn dashed");
    const plain = await render(ACTIVITY);
    expect(plain.svg).not.toContain("stroke-dasharray");
    expect(plain.alt).not.toContain("elsewhere");
    // One such day in the year is said in the singular.
    const one = await render({
      ...ACTIVITY,
      weeks: weeks((i) => (i === 52 ? 2 : 0)).map((w, i) => ({ ...w, elsewhereDays: i === 52 ? 1 : 0 })),
    });
    expect(one.alt).toContain("One of them was active only in private repos no source reads");
    // A full week with 3 elsewhere days: the last three strokes, the 5th (the gate) included, are dashed.
    const full = await render({ ...ACTIVITY, weeks: weeks(() => 7).map((w) => ({ ...w, elsewhereDays: 3 })) });
    const body = full.svg.match(/<g class="stroke-accent"[^>]*>(.*?)<\/g>/)?.[1] ?? "";
    expect((body.match(/<line [^>]*\/>/g) ?? []).map((line) => line.includes("stroke-dasharray"))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect((await drawnLines(plain.svg)).map((l) => l.text)).not.toContain("Only in private repos no source reads");
  });

  test("underlines this week, so it stands out by shape where play and accent are one color", async () => {
    for (const preset of ["monochrome", "high-contrast"] as const) {
      const svg = (await renderCard(activityCard(ACTIVITY, { ...look("signal"), preset }), FONTS)).svg;
      // One underline under the tally's last glyph, and one in the key.
      expect(svg.match(/<rect class="fill-play"/g)).toHaveLength(2);
    }
    // A quiet current week is still underlined, under its dot.
    const quietNow = await render({ ...ACTIVITY, weeks: weeks((i) => (i === 52 ? 0 : 3)) });
    expect(quietNow.svg.match(/<rect class="fill-play"/g)).toHaveLength(2);
    expect(quietNow.svg).not.toContain('class="stroke-play"');
  });

  test("more than seven days still draws a full week, in 2 px strokes", async () => {
    const svg = (await render({ ...ACTIVITY, weeks: weeks(() => 9) })).svg;
    const groups = [
      ...svg.matchAll(/scale\(([0-9.]+)\)"><g class="stroke-accent" stroke-width="([0-9.]+)"[^>]*>(.*?)<\/g>/g),
    ];
    expect(groups.length).toBeGreaterThan(0);
    for (const [, scale, width, body] of groups) {
      expect(body?.match(/<line /g)).toHaveLength(7);
      expect(Number(width) * Number(scale)).toBeCloseTo(2);
    }
  });

  test("labels each row of weeks with the month its first week starts in", async () => {
    const labels = async (width: CardLook["width"]) =>
      (await drawnLines((await render(ACTIVITY, look("instrument", width))).svg))
        .filter((l) => l.style === "label-mono" && l.text !== "tallied")
        .map((l) => l.text);
    // Eleven weeks to a row narrow, from 1 December 2025; 27 wide.
    expect(await labels("narrow")).toEqual(["DEC", "FEB", "MAY", "JUL", "OCT"]);
    expect(await labels("wide")).toEqual(["DEC", "JUN"]);
  });

  test("each glyph is drawn full size on a whole pixel, clear of the next, and the row fits the card", async () => {
    for (const width of CARD_WIDTHS) {
      const svg = (await render(ACTIVITY, look("signal", width))).svg;
      const placed = [...svg.matchAll(/<g transform="translate\(([0-9.]+) [0-9.]+\) scale\(([0-9.]+)\)">/g)].map(
        (m) => ({ x: Number(m[1]), scale: Number(m[2]) }),
      );
      expect(placed).toHaveLength(53);
      for (const { x, scale } of placed) expect([x, scale]).toEqual([Math.round(x), 1]);
      const perRow = width === "narrow" ? 11 : 27;
      for (let i = 1; i < perRow; i++) {
        expect((placed[i]?.x ?? 0) - (placed[i - 1]?.x ?? 0)).toBeGreaterThanOrEqual(26);
      }
      const inner = CARD.widths[width] - CARD.padding * 2;
      expect((placed[perRow - 1]?.x ?? 0) + 26).toBeLessThanOrEqual(inner);
    }
  });

  test("wide Ledger sets its four figures in two columns of two", async () => {
    const svg = (await render(ACTIVITY, look("ledger", "wide"))).svg;
    // Each column is half the safe area, less the gap between the two (space.7).
    const half = (CARD.widths.wide - CARD.padding * 2 - SPACE[7]) / 2;
    expect(svg.match(new RegExp(`width="${half}" height="1"/>`, "g"))).toHaveLength(4);
  });

  test("a year with no activity draws every week as a dot and no strokes", async () => {
    const quiet = { streak: 0, longest: 0, activeDays: 0, weeks: weeks(() => 0), timezone: undefined };
    for (const layout of CARD_LAYOUTS) {
      const card = await render(quiet, look(layout));
      expect(card.svg).not.toContain('class="stroke-accent"');
      expect(card.svg.match(/<circle class="fill-text-muted"/g)).toHaveLength(54);
      expect(card.alt).toContain("current streak 0 days, longest 0 days; 0 active days, in 0 of 53 weeks");
    }
  });

  test("one day reads in the singular", async () => {
    const one = { ...ACTIVITY, streak: 1, longest: 1, activeDays: 1, weeks: weeks((i) => (i === 52 ? 1 : 0)) };
    const card = await render(one);
    expect(card.alt).toContain(
      "current streak 1 day, longest 1 day; 1 active day, in 1 of 53 weeks. This week so far: 1 active day.",
    );
  });
});
