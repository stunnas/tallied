import { describe, expect, test } from "bun:test";
import type { Shown } from "./settings-draft.ts";
import { changesBetween } from "./settings-summary.ts";

const base: Shown = {
  editable: true,
  sources: [{ label: "s1", secret: "TALLIED_SOURCE_1" }],
  timezone: undefined,
  scheduleHour: "default",
  countReposYouDontOwn: true,
  coAuthoredLines: "none",
  exclude: ["docs/**"],
};

describe("changesBetween", () => {
  test("nothing changed: nothing listed", () => {
    expect(changesBetween(base, { ...base })).toEqual([]);
  });

  test("each setting in Settings' own words, in the order Settings lists them", () => {
    const after: Shown = {
      ...base,
      sources: [{ label: "Personal", secret: "TALLIED_SOURCE_1" }],
      countReposYouDontOwn: false,
      coAuthoredLines: "split",
      timezone: "Europe/Berlin",
      scheduleHour: 22,
    };
    expect(changesBetween(base, after)).toEqual([
      { name: "Source 1's label", from: "s1", to: "Personal" },
      { name: "Count repos you don't own", from: "Counted", to: "Not counted" },
      { name: "Lines in shared commits", from: "None", to: "Split" },
      { name: "Time zone", from: "UTC (not set)", to: "Europe/Berlin" },
      { name: "Publishes from", from: "06:00 (default)", to: "22:00" },
    ]);
  });

  test("excluded paths added and removed, one change each", () => {
    expect(changesBetween(base, { ...base, exclude: ["dist/**"] })).toEqual([
      { name: "Excluded path", from: undefined, to: "dist/**" },
      { name: "Excluded path", from: "docs/**", to: undefined },
    ]);
  });

  test("a source added or taken away names the side it's on", () => {
    const two: Shown = { ...base, sources: [...base.sources, { label: "s2", secret: "TALLIED_SOURCE_2" }] };
    expect(changesBetween(base, two)).toEqual([
      { name: "Source 2's label", from: undefined, to: "s2" },
      { name: "Source 2's secret", from: undefined, to: "TALLIED_SOURCE_2" },
    ]);
    expect(changesBetween(two, base).map((change) => [change.from, change.to])).toEqual([
      ["s2", undefined],
      ["TALLIED_SOURCE_2", undefined],
    ]);
  });
});
