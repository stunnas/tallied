import { describe, expect, test } from "bun:test";
import { TROPHY_GUIDE } from "@tallied/core";
import { levelLabel, levelsLine, topLevel, trophyTileFigures } from "./trophy-figures.ts";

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

  test("a share's unit is written once, at the end", () => {
    const share = TROPHY_GUIDE.find((g) => g.unit === "%");
    if (share === undefined) throw new Error("no trophy reads a share");
    expect(levelsLine(share)?.endsWith("%")).toBe(true);
    expect(levelsLine(share)?.split("%")).toHaveLength(2);
  });
});

describe("levelLabel", () => {
  test("says a level of five, earned for one level, and not yet for none", () => {
    expect(levelLabel(4, 5)).toBe("Level 4 of 5");
    expect(levelLabel(1, 1)).toBe("Earned");
    expect(levelLabel(0, 5)).toBe("Not yet");
    expect(levelLabel(0, 1)).toBe("Not yet");
  });
});
