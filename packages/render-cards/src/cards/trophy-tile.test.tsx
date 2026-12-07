import { describe, expect, test } from "bun:test";
import { TROPHY_GUIDE } from "@tallied/core";
import { CARD_LAYOUTS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS, STYLES } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { trophyFigures } from "../examples/trophies.ts";
import { LEVELS_SEPARATOR, trophyTileFigures } from "./shared/trophy-figures.ts";
import { TILE_TEXT_X, type TrophyTileFigures, trophyTile } from "./trophy-tile.tsx";

const FONTS = new URL("../../fonts/", import.meta.url);

const NIGHT_OWL: TrophyTileFigures = {
  id: "night-owl",
  name: "Night Owl",
  card: "Rhythm",
  about: "Commits from midnight to 5 am",
  levels: "5 · 10 · 25 · 50 · 100",
  level: 3,
  maxLevel: 5,
};

const look = (extra: Partial<CardLook> = {}): CardLook => ({
  layout: "signal",
  preset: "signal",
  mode: "dark",
  width: "narrow",
  ...extra,
});

/** Every trophy as the gallery draws it, at its top level. */
const ALL: TrophyTileFigures[] = TROPHY_GUIDE.map(trophyFigures);

/** The room the text column has: the safe area less the badge and its gap. */
const TEXT_ROOM = CARD.widths.narrow - CARD.padding * 2 - TILE_TEXT_X;

describe("the trophy tile", () => {
  test.each(PRESETS.flatMap((preset) => CARD_LAYOUTS.map((layout) => [preset, layout] as const)))(
    "%s preset, %s layout: every trophy passes the card check, with every line drawn whole in the faces it embeds",
    async (preset, layout) => {
      for (const figures of ALL) {
        const card = await renderCard(trophyTile(figures, look({ preset, layout })), FONTS);
        for (const line of await drawnLines(card.svg)) {
          expect([figures.id, line.text, line.text.includes("…")]).toEqual([figures.id, line.text, false]);
          // The header runs the whole width; the rest sits in the text column, right of the badge.
          const header = line.text === `${figures.card} trophy` || line.text === "tallied";
          const room = header ? CARD.widths.narrow - CARD.padding * 2 : TEXT_ROOM;
          expect([figures.id, line.text, line.width <= room]).toEqual([figures.id, line.text, true]);
          expect([figures.id, line.text, line.fallback]).toEqual([figures.id, line.text, false]);
        }
      }
    },
    120_000,
  );

  test.each(PRESETS.flatMap((preset) => CARD_LAYOUTS.map((layout) => [preset, layout] as const)))(
    "%s preset, %s layout: every trophy's tile is the same height, so tiles side by side line up",
    async (preset, layout) => {
      const heights = new Set<number>();
      for (const figures of ALL)
        heights.add((await renderCard(trophyTile(figures, look({ preset, layout })), FONTS)).height);
      // A one-level trophy with no minimum and a five-level one with one draw the same three lines at the same height.
      const { levels: _, ...noLevels } = NIGHT_OWL;
      heights.add(
        (await renderCard(trophyTile({ ...noLevels, level: 1, maxLevel: 1 }, look({ preset, layout })), FONTS)).height,
      );
      heights.add(
        (await renderCard(trophyTile({ ...NIGHT_OWL, from: "10 commits or more" }, look({ preset, layout })), FONTS))
          .height,
      );
      expect(heights.size).toBe(1);
    },
    120_000,
  );

  test("draws the same three lines on every tile, its levels or One level last, and never its minimum", async () => {
    const texts = async (figures: TrophyTileFigures) =>
      (await drawnLines((await renderCard(trophyTile(figures, look()), FONTS)).svg)).map((line) => line.text);
    const nineToFive = ALL.find((t) => t.id === "nine-to-five");
    if (nineToFive?.from === undefined) throw new Error("Nine to Five has a minimum in the guide");
    expect(await texts(nineToFive)).toEqual([
      "Rhythm trophy",
      "tallied",
      "Nine to Five",
      nineToFive.about,
      "One level",
    ]);
    expect(await texts(NIGHT_OWL)).toEqual([
      "Rhythm trophy",
      "tallied",
      "Night Owl",
      "Commits from midnight to 5 am",
      "Levels 5 · 10 · 25 · 50 · 100",
    ]);
  });

  test("is 152 px tall: the header, its gap and the three lines, between the card's padding", async () => {
    expect((await renderCard(trophyTile(NIGHT_OWL, look()), FONTS)).height).toBe(152);
  });

  test("draws one tally stroke in play per level, the fifth across the four, and none for a one-level trophy", async () => {
    const played = async (figures: TrophyTileFigures) => {
      const svg = (await renderCard(trophyTile(figures, look()), FONTS)).svg;
      return {
        play: (svg.match(/<line class="stroke-play"/g) ?? []).length,
        subtle: (svg.match(/<line class="stroke-border-subtle"/g) ?? []).length,
      };
    };
    // An earned level also draws one play-colored mark under its number in the levels line: one more play line.
    expect(await played({ ...NIGHT_OWL, level: 0 })).toEqual({ play: 0, subtle: 5 });
    expect(await played({ ...NIGHT_OWL, level: 3 })).toEqual({ play: 3 + 1, subtle: 2 });
    expect(await played({ ...NIGHT_OWL, level: 4 })).toEqual({ play: 4 + 1, subtle: 1 });
    expect(await played({ ...NIGHT_OWL, level: 5 })).toEqual({ play: 5 + 1, subtle: 0 });
    const { levels: _, ...noLevels } = NIGHT_OWL;
    expect(await played({ ...noLevels, level: 1, maxLevel: 1 })).toEqual({ play: 0, subtle: 0 });
  });

  test("the level reached is drawn in the full text color with a play mark under it; none before the first", async () => {
    const drawn = async (figures: TrophyTileFigures) => {
      const svg = (await renderCard(trophyTile(figures, look()), FONTS)).svg;
      const levels = [...svg.matchAll(/<text class="t-label-mono[^"]*"[^>]*>(.*?)<\/text>/g)].at(-1)?.[1] ?? "";
      // The mark is the one play line drawn level, as the tally's strokes aren't.
      const mark = [
        ...svg.matchAll(/<line class="stroke-play" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="\2"/g),
      ].map((m) => ({ x1: Number(m[1]), x2: Number(m[3]) }));
      return {
        bright: [...svg.matchAll(/<tspan class="fill-text-default">([^<]*)<\/tspan>/g)].map((m) => m[1]),
        text: levels.replace(/<[^>]+>/g, ""),
        mark,
        // The levels line is the last label-mono text (a header's wordmark can be label-mono too).
        textX: Number([...svg.matchAll(/<text class="t-label-mono[^"]*" x="([\d.]+)"/g)].at(-1)?.[1]),
        svg,
      };
    };
    // Night Owl's levels are 5 · 10 · 25 · 50 · 100: each level marks its own number, the line whole and in order.
    const marks: { x1: number; x2: number }[] = [];
    for (const [level, number] of [
      [1, "5"],
      [2, "10"],
      [3, "25"],
      [4, "50"],
      [5, "100"],
    ] as const) {
      const at = await drawn({ ...NIGHT_OWL, level });
      expect([level, at.bright, at.text, at.mark.length]).toEqual([
        level,
        [number],
        "Levels 5 · 10 · 25 · 50 · 100",
        1,
      ]);
      const mark = at.mark[0];
      if (mark === undefined) throw new Error("no mark");
      marks.push(mark);
    }
    // Each mark starts past "Levels " and further along at each level, and the three-digit 100 is the widest.
    expect(marks.every((m, i) => i === 0 || m.x1 > (marks[i - 1]?.x1 ?? Number.POSITIVE_INFINITY))).toBe(true);
    const widths = marks.map((m) => m.x2 - m.x1);
    expect(Math.max(...widths)).toBe(widths[4] ?? Number.NaN);
    expect(widths[1]).toBeGreaterThan(widths[0] ?? 0);
    const level1 = await drawn({ ...NIGHT_OWL, level: 1 });
    expect(level1.mark[0]?.x1 ?? 0).toBeGreaterThan(level1.textX);
    const none = await drawn({ ...NIGHT_OWL, level: 0 });
    expect([none.bright, none.mark]).toEqual([[], []]);
    // At the top level "100" ends the line: the mark ends at its last digit, not past the spacing after it.
    const top = await drawn({ ...NIGHT_OWL, level: 5 });
    const line = (await drawnLines(top.svg)).filter((l) => l.style === "label-mono").at(-1);
    const end = top.textX + (line?.width ?? 0) - STYLES["label-mono"].letterSpacing;
    expect(Math.abs((top.mark[0]?.x2 ?? 0) - end)).toBeLessThan(0.05);
  });

  test("the alt names the level reached by its number, and none before the first", async () => {
    const alt = async (level: number) => (await renderCard(trophyTile({ ...NIGHT_OWL, level }, look()), FONTS)).alt;
    const about =
      "Night Owl, a trophy on the Rhythm card: Commits from midnight to 5 am; levels 5, 10, 25, 50 and 100.";
    expect(await alt(0)).toBe(`${about} Drawn at level 0 of 5.`);
    expect(await alt(2)).toBe(`${about} Drawn at level 2 of 5: 10.`);
    expect(await alt(5)).toBe(`${about} Drawn at level 5 of 5: 100.`);
  });

  test("a share draws its unit with every level, so the marked level carries it, and its alt says the same", async () => {
    const guide = TROPHY_GUIDE.find((g) => g.id === "tidy-history");
    if (guide === undefined) throw new Error("no Tidy History");
    const tidy = trophyTileFigures(guide, 2);
    const card = await renderCard(trophyTile(tidy, look()), FONTS);
    const numbers = tidy.levels?.split(LEVELS_SEPARATOR) ?? [];
    expect(numbers.every((n) => n.endsWith("%"))).toBe(true);
    // Drawn whole (not cut), the reached level bright with its unit.
    const line = (await drawnLines(card.svg)).filter((l) => l.style === "label-mono").at(-1)?.text;
    expect(line).toBe(`Levels ${numbers.join(LEVELS_SEPARATOR)}`);
    expect(card.svg).toContain(`<tspan class="fill-text-default">${numbers[1]}</tspan>`);
    expect(card.alt).toContain(`levels ${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}.`);
    expect(card.alt).toEndWith(`Drawn at level 2 of 5: ${numbers[1]}.`);
    expect(card.alt).not.toContain("%%");
  });

  test("a levels line too long for the tile is cut with no mark, rather than marked in pieces that overflow", async () => {
    const long = { ...NIGHT_OWL, levels: "1000000000 · 2000000000 · 3000000000 · 4000000000 · 5000000000", level: 2 };
    const svg = (await renderCard(trophyTile(long, look()), FONTS)).svg;
    expect(svg).toContain("…");
    expect(svg).not.toContain('class="fill-text-default"');
    // Only the tally's two earned strokes are in play.
    expect((svg.match(/<line class="stroke-play"/g) ?? []).length).toBe(2);
  });

  test("draws a trophy not yet earned with its badge in the subtle border, and an earned one in play", async () => {
    const { levels: _, ...one } = NIGHT_OWL;
    // The outline and the icon both take the class: one <rect> and one <g> drawn with fill="none".
    const badge = async (figures: TrophyTileFigures) => {
      const svg = (await renderCard(trophyTile(figures, look()), FONTS)).svg;
      return [...svg.matchAll(/<(?:rect|g) class="(stroke-[a-z-]+)" fill="none"/g)].map((m) => m[1]);
    };
    expect(await badge({ ...one, level: 0, maxLevel: 1 })).toEqual(["stroke-border-subtle", "stroke-border-subtle"]);
    expect(await badge({ ...one, level: 1, maxLevel: 1 })).toEqual(["stroke-play", "stroke-play"]);
    expect(await badge({ ...NIGHT_OWL, level: 0 })).toEqual(["stroke-border-subtle", "stroke-border-subtle"]);
  });

  test("says what it shows in its title and alt text", async () => {
    const card = await renderCard(trophyTile(NIGHT_OWL, look()), FONTS);
    expect(card.svg).toContain('<title id="card-title">Tallied trophy: Night Owl</title>');
    expect(card.alt).toBe(
      "Night Owl, a trophy on the Rhythm card: Commits from midnight to 5 am; levels 5, 10, 25, 50 and 100. " +
        "Drawn at level 3 of 5: 25.",
    );
    const nineToFive = ALL.find((t) => t.id === "nine-to-five");
    if (nineToFive === undefined) throw new Error("Nine to Five isn't in the guide");
    const one = await renderCard(trophyTile({ ...nineToFive, level: 0 }, look()), FONTS);
    expect(one.alt).toContain("from 10 commits or more; one level. Not yet earned.");
    // The alt text says it in full where the tile line is short.
    expect(one.alt).toContain("80% or more of commits on weekdays, 9 am to 5 pm");
  });

  test("refuses a level it can't draw, a trophy with no icon, and a layout that isn't one", () => {
    const refused = "a trophy's level is a whole number from 0 to its levels";
    expect(() => trophyTile({ ...NIGHT_OWL, level: 6 }, look())).toThrow(refused);
    expect(() => trophyTile({ ...NIGHT_OWL, level: -1 }, look())).toThrow(refused);
    expect(() => trophyTile({ ...NIGHT_OWL, level: 2.5 }, look())).toThrow(refused);
    const { levels: _, ...one } = NIGHT_OWL;
    expect(() => trophyTile({ ...one, level: 2, maxLevel: 1 }, look())).toThrow(refused);
    expect(() => trophyTile(NIGHT_OWL, { ...look(), layout: "grid" } as unknown as CardLook)).toThrow(
      '"grid" isn\'t a card layout',
    );
    expect(() =>
      trophyTile({ ...NIGHT_OWL, id: "not-a-trophy" }, look()).layout({ width: 300, fit: () => ({}) as never }),
    ).toThrow('no icon for the trophy "not-a-trophy"');
  });
});
