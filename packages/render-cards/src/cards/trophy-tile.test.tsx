import { describe, expect, test } from "bun:test";
import { TROPHY_GUIDE } from "@tallied/core";
import { CARD_LAYOUTS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { trophyFigures } from "../examples/trophies.ts";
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
    const reached = async (level: number) => {
      const svg = (await renderCard(trophyTile({ ...NIGHT_OWL, level }, look()), FONTS)).svg;
      return {
        bright: [...svg.matchAll(/<tspan class="fill-text-default">([^<]*)<\/tspan>/g)].map((m) => m[1]),
      };
    };
    // Night Owl's levels are 5 · 10 · 25 · 50 · 100.
    expect((await reached(2)).bright).toEqual(["10"]);
    expect((await reached(5)).bright).toEqual(["100"]);
    expect((await reached(0)).bright).toEqual([]);
    // Its text is still the whole levels line, in order.
    const svg = (await renderCard(trophyTile({ ...NIGHT_OWL, level: 2 }, look()), FONTS)).svg;
    const line = svg.match(/<text class="t-label-mono[^"]*"[^>]*>(.*?)<\/text>/)?.[1]?.replace(/<[^>]+>/g, "");
    expect(line).toBe("Levels 5 · 10 · 25 · 50 · 100");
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
        "Drawn at level 3 of 5.",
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
