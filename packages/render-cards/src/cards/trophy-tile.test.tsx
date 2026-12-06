import { describe, expect, test } from "bun:test";
import { TROPHY_GUIDE } from "@tallied/core";
import { CARD_LAYOUTS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { levelsLine } from "../examples/trophies.ts";
import { type TrophyTileFigures, trophyTile } from "./trophy-tile.tsx";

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

/** Every trophy as the guide writes it, at its top level. */
const ALL: TrophyTileFigures[] = TROPHY_GUIDE.map((g) => {
  const levels = levelsLine(g);
  return {
    id: g.id,
    name: g.name,
    card: g.card,
    about: g.about,
    ...(g.from === undefined ? {} : { from: g.from }),
    ...(levels === undefined ? {} : { levels }),
    level: g.levels === undefined ? 1 : 5,
    maxLevel: g.levels === undefined ? 1 : 5,
  };
});

describe("the trophy tile", () => {
  test.each(PRESETS.flatMap((preset) => CARD_LAYOUTS.map((layout) => [preset, layout] as const)))(
    "%s preset, %s layout: every trophy passes the card check, with every line drawn whole in the faces it embeds",
    async (preset, layout) => {
      for (const figures of ALL) {
        const card = await renderCard(trophyTile(figures, look({ preset, layout })), FONTS);
        for (const line of await drawnLines(card.svg)) {
          expect([figures.id, line.text, line.text.includes("…")]).toEqual([figures.id, line.text, false]);
          expect([figures.id, line.text, line.width <= CARD.widths.narrow - CARD.padding * 2]).toEqual([
            figures.id,
            line.text,
            true,
          ]);
          expect([figures.id, line.text, line.fallback]).toEqual([figures.id, line.text, false]);
        }
      }
    },
    120_000,
  );

  test("draws one tally stroke in play per level, the fifth across the four, and none for a one-level trophy", async () => {
    const played = async (figures: TrophyTileFigures) => {
      const svg = (await renderCard(trophyTile(figures, look()), FONTS)).svg;
      return {
        play: (svg.match(/<line class="stroke-play"/g) ?? []).length,
        subtle: (svg.match(/<line class="stroke-border-subtle"/g) ?? []).length,
      };
    };
    expect(await played({ ...NIGHT_OWL, level: 0 })).toEqual({ play: 0, subtle: 5 });
    expect(await played({ ...NIGHT_OWL, level: 3 })).toEqual({ play: 3, subtle: 2 });
    expect(await played({ ...NIGHT_OWL, level: 5 })).toEqual({ play: 5, subtle: 0 });
    const { levels: _, ...noLevels } = NIGHT_OWL;
    expect(await played({ ...noLevels, level: 1, maxLevel: 1 })).toEqual({ play: 0, subtle: 0 });
  });

  test("says what it shows in its title and alt text", async () => {
    const card = await renderCard(trophyTile(NIGHT_OWL, look()), FONTS);
    expect(card.svg).toContain('<title id="card-title">Tallied trophy: Night Owl</title>');
    expect(card.alt).toBe(
      "Night Owl, a trophy on the Rhythm card: Commits from midnight to 5 am; levels 5 · 10 · 25 · 50 · 100. " +
        "Drawn at level 3 of 5.",
    );
    const one = await renderCard(
      trophyTile({ ...ALL.find((t) => t.id === "nine-to-five"), level: 0 } as TrophyTileFigures, look()),
      FONTS,
    );
    expect(one.alt).toContain("from 10 commits or more; one level. Not yet earned.");
  });

  test("refuses a level it can't draw, a trophy with no icon, and a layout that isn't one", () => {
    expect(() => trophyTile({ ...NIGHT_OWL, level: 6 }, look())).toThrow("a trophy's level is 0 to its levels");
    expect(() => trophyTile({ ...NIGHT_OWL, level: -1 }, look())).toThrow("a trophy's level is 0 to its levels");
    expect(() => trophyTile(NIGHT_OWL, { ...look(), layout: "grid" } as unknown as CardLook)).toThrow(
      '"grid" isn\'t a card layout',
    );
    expect(() =>
      trophyTile({ ...NIGHT_OWL, id: "not-a-trophy" }, look()).layout({ width: 300, fit: () => ({}) as never }),
    ).toThrow('no icon for the trophy "not-a-trophy"');
  });
});
