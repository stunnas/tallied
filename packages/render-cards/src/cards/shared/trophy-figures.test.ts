import { describe, expect, test } from "bun:test";
import { TROPHY_GUIDE } from "@tallied/core";
import { LEVELS_SEPARATOR, levelsLine, topLevel, trophyAbout, trophyTileFigures } from "./trophy-figures.ts";

const guide = (id: string) => {
  const found = TROPHY_GUIDE.find((g) => g.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found;
};

describe("trophyTileFigures", () => {
  test("a trophy with levels, at the level asked for, under its card's title", () => {
    expect(trophyTileFigures(guide("night-owl"), 3)).toMatchObject({
      id: "night-owl",
      card: "Rhythm",
      levels: "5 · 10 · 25 · 50 · 100",
      level: 3,
      maxLevel: 5,
    });
  });

  test("a trophy with one level has no levels line, and its top level is 1", () => {
    const figures = trophyTileFigures(guide("first-merge"), 0);
    expect(figures.levels).toBeUndefined();
    expect(figures).toMatchObject({ level: 0, maxLevel: 1 });
    expect(topLevel(guide("first-merge"))).toBe(1);
  });

  test("a share writes its unit with every level, so the level a tile marks carries it", () => {
    const shares = TROPHY_GUIDE.filter((g) => g.unit === "%");
    expect(shares.map((g) => g.id)).toEqual(["tidy-history", "test-minded"]);
    for (const share of shares) {
      const levels = levelsLine(share)?.split(LEVELS_SEPARATOR) ?? [];
      expect([share.id, levels.length, levels.every((level) => /^\d+%$/.test(level))]).toEqual([share.id, 5, true]);
    }
  });
});

describe("levelsLine and trophyAbout", () => {
  test("Full Tally's top level is every week; the about line reads its levels aloud, with commas", () => {
    expect(levelsLine(guide("full-tally"))?.endsWith("every week")).toBe(true);
    const about = trophyAbout(trophyTileFigures(guide("full-tally"), 2));
    expect(about).toStartWith("Full Tally, a trophy on the Activity card: ");
    expect(about).toEndWith("levels 10, 20, 30, 40 and every week");
    expect(about).not.toContain("·");
  });
});
